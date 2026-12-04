import express from "express";
import mongoose from "mongoose";
import ActivityChallenge from "../models/ActivityChallenge.js";
import ActivityEvent from "../models/ActivityEvent.js";
import User from "../models/User.js";
import { protect } from "../middleware/auth.middleware.js";
import { getCurrentChallenges } from "../services/activities.service.js";
import { applyStreak, refreshCinephileScore } from "../services/cinephile-score.service.js";

const router = express.Router();
let indexesReady;
const ensureActivityIndexes = () => {
  if (!indexesReady) {
    indexesReady = Promise.all([
      ActivityEvent.collection.createIndex(
        { userId: 1, challengeId: 1 },
        { unique: true, partialFilterExpression: { challengeId: { $type: "objectId" } } }
      ),
      ActivityEvent.collection.createIndex({ userId: 1, occurredAt: -1, _id: -1 }),
      ActivityEvent.collection.createIndex({ eventType: 1, occurredAt: -1 }),
      ActivityEvent.collection.createIndex({ challengeId: 1, occurredAt: -1 }),
      ActivityChallenge.collection.createIndex({ type: 1, periodKey: 1 }, { unique: true })
    ]).catch((error) => {
      indexesReady = null;
      throw error;
    });
  }
  return indexesReady;
};

const serializeChallenge = (challenge, event = null) => {
  if (!challenge) return null;
  const result = {
    id: String(challenge._id),
    type: challenge.type,
    periodKey: challenge.periodKey,
    prompt: challenge.prompt,
    choices: challenge.choices.map(({ id, label, image, tvdbId, voteCount }) => ({ id, label, image, tvdbId, voteCount })),
    totalVotes: challenge.totalVotes,
    startsAt: challenge.startsAt,
    endsAt: challenge.endsAt,
    contentSource: challenge.contentSource,
    sourceUrl: challenge.sourceUrl,
    participation: event ? {
      choiceId: event.selectedChoiceId,
      isCorrect: event.isCorrect,
      occurredAt: event.occurredAt
    } : null
  };
  if (event && challenge.type === "quiz") {
    result.correctChoiceId = challenge.correctChoiceId;
  }
  return result;
};

router.get("/current", protect, async (req, res, next) => {
  try {
    await ensureActivityIndexes();
    const { quiz, battle } = await getCurrentChallenges();
    const activeChallenges = [quiz, battle].filter(Boolean);
    const events = activeChallenges.length
      ? await ActivityEvent.find({ userId: req.user.id, challengeId: { $in: activeChallenges.map((challenge) => challenge._id) } }).lean()
      : [];
    const byChallenge = new Map(events.map((event) => [String(event.challengeId), event]));
    res.json({
      quiz: quiz ? serializeChallenge(quiz, byChallenge.get(String(quiz._id))) : null,
      battle: battle ? serializeChallenge(battle, byChallenge.get(String(battle._id))) : null
    });
  } catch (error) { next(error); }
});

router.get("/history", protect, async (req, res, next) => {
  try {
    await ensureActivityIndexes();
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = { userId: req.user.id };
    if (req.query.beforeAt && !Number.isNaN(Date.parse(req.query.beforeAt)) && mongoose.isValidObjectId(req.query.beforeId)) {
      const beforeAt = new Date(req.query.beforeAt);
      filter.$or = [
        { occurredAt: { $lt: beforeAt } },
        { occurredAt: beforeAt, _id: { $lt: req.query.beforeId } }
      ];
    }
    const events = await ActivityEvent.find(filter)
      .sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).populate("challengeId").lean();
    const hasMore = events.length > limit;
    const rows = events.slice(0, limit).map((event) => ({
      id: String(event._id),
      type: event.eventType,
      challenge: event.challengeId ? {
        type: event.challengeId.type,
        periodKey: event.challengeId.periodKey,
        prompt: event.challengeId.prompt,
        choices: event.challengeId.choices.map(({ id, label }) => ({ id, label }))
      } : null,
      choiceId: event.selectedChoiceId,
      isCorrect: event.isCorrect,
      occurredAt: event.occurredAt
    }));
    res.json({ events: rows, nextCursor: hasMore ? { occurredAt: events[limit - 1].occurredAt, id: String(events[limit - 1]._id) } : null });
  } catch (error) { next(error); }
});

router.post("/:challengeId/participate", protect, async (req, res, next) => {
  let session;
  let response = null;
  try {
    session = await mongoose.startSession();
    await ensureActivityIndexes();
    if (!mongoose.isValidObjectId(req.params.challengeId)) {
      return res.status(400).json({ message: "Invalid challenge" });
    }
    const choiceId = String(req.body.choiceId || "");
    await session.withTransaction(async () => {
      const challenge = await ActivityChallenge.findOne({
        _id: req.params.challengeId,
        status: "active",
        startsAt: { $lte: new Date() },
        endsAt: { $gt: new Date() }
      }).select("+correctChoiceId").session(session);
      if (!challenge) {
        const error = new Error("This activity has ended or does not exist.");
        error.status = 404;
        throw error;
      }
      if (!challenge.choices.some((choice) => choice.id === choiceId)) {
        const error = new Error("Choose one of the listed answers.");
        error.status = 400;
        throw error;
      }

      const already = await ActivityEvent.exists({ userId: req.user.id, challengeId: challenge._id }).session(session);
      if (already) {
        const error = new Error("You have already participated in this activity.");
        error.status = 409;
        throw error;
      }

      const isCorrect = challenge.type === "quiz" ? choiceId === challenge.correctChoiceId : null;
      await ActivityEvent.create([{
        userId: req.user.id,
        eventType: challenge.type === "quiz" ? "quiz_answered" : "battle_voted",
        challengeId: challenge._id,
        entityType: "activity_challenge",
        entityId: String(challenge._id),
        selectedChoiceId: choiceId,
        isCorrect,
        metadata: { periodKey: challenge.periodKey }
      }], { session });
      const choiceIndex = challenge.choices.findIndex((choice) => choice.id === choiceId);
      await ActivityChallenge.updateOne(
        { _id: challenge._id },
        { $inc: { totalVotes: 1, [`choices.${choiceIndex}.voteCount`]: 1 } },
        { session }
      );

      const user = await User.findById(req.user.id).session(session);
      if (!user) {
        const error = new Error("User not found.");
        error.status = 404;
        throw error;
      }
      if (challenge.type === "quiz") {
        user.quizzesPlayed += 1;
        if (isCorrect) user.quizzesWon += 1;
      } else {
        user.battlesPlayed += 1;
      }
      applyStreak(user);
      await user.save({ session });
      response = { challengeId: String(challenge._id), choiceId, isCorrect };
    });

    await refreshCinephileScore(req.user.id).catch(() => null);
    const challenge = await ActivityChallenge.findById(response.challengeId).select("+correctChoiceId");
    const event = await ActivityEvent.findOne({ userId: req.user.id, challengeId: challenge._id }).lean();
    res.status(201).json({ challenge: serializeChallenge(challenge, event) });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.code === 11000) return res.status(409).json({ message: "You have already participated in this activity." });
    next(error);
  } finally {
    if (session) await session.endSession();
  }
});

export default router;
