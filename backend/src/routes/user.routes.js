import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import FriendRequest, { friendPairKey } from "../models/FriendRequest.js";
import Notification from "../models/Notification.js";
import { protect } from "../middleware/auth.middleware.js";
import { serializeUser } from "../utils/user.serializer.js";
import { buildOnboardingFields, normalizeActors, normalizeMovies, normalizeStringList } from "../utils/onboarding.js";
import { recordUserRating, removeLikeRating } from "../services/knn-collect.service.js";
import { createNotification } from "../services/notification.service.js";
import { deleteAvatarImage, getAvatarBucket, saveAvatarImage } from "../services/avatar-storage.service.js";
import {
  applyStreak,
  refreshCinephileScore
} from "../services/cinephile-score.service.js";

const SCORE_TTL_MS = 10 * 60 * 1000;

const recordActivity = async (user, { streak = true } = {}) => {
  if (streak) applyStreak(user);
  await refreshCinephileScore(user);
};

const router = express.Router();

const loadSafeUser = (id) =>
  User.findById(id)
    .select("-password")
    .populate("friends", "name email avatar bio")
    .populate("followers", "name email avatar bio")
    .populate("following", "name email avatar bio")
    .populate("pendingRequests", "name email avatar bio")
    .lean();

const getUserOr404 = async (id, res) => {
  const user = await User.findById(id);
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return null;
  }
  return user;
};

/** Public profile image URLs contain an immutable GridFS file ID for CDN caching. */
router.get("/avatar/:userId/:fileId", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId) || !mongoose.isValidObjectId(req.params.fileId)) {
      return res.sendStatus(404);
    }
    const user = await User.findById(req.params.userId).select("avatarFileId").lean();
    if (!user?.avatarFileId || String(user.avatarFileId) !== req.params.fileId) return res.sendStatus(404);
    const bucket = getAvatarBucket();
    const fileId = new mongoose.mongo.ObjectId(req.params.fileId);
    const file = await bucket.find({ _id: fileId, "metadata.userId": req.params.userId }).limit(1).next();
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.contentType)) return res.sendStatus(404);
    res.set({
      "Content-Type": file.contentType,
      "Content-Length": String(file.length),
      "Cache-Control": "public, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff"
    });
    const download = bucket.openDownloadStream(fileId);
    download.on("error", (error) => {
      if (!res.headersSent) return res.sendStatus(404);
      res.destroy(error);
    });
    download.pipe(res);
  } catch (error) { next(error); }
});

/** Upload a validated image and keep only its GridFS ID and URL on the user. */
router.post("/me/avatar", protect, async (req, res, next) => {
  let uploadedFileId = null;
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    const previousFileId = user.avatarFileId;
    const stored = await saveAvatarImage({ userId: user._id, imageData: req.body.imageData });
    uploadedFileId = stored.fileId;
    user.avatarFileId = stored.fileId;
    user.avatar = `/api/users/avatar/${user._id}/${stored.fileId}`;
    await user.save();
    await deleteAvatarImage(previousFileId).catch((error) => console.error("Old profile image cleanup failed:", error.message));
    res.json({ avatar: user.avatar });
  } catch (error) {
    if (uploadedFileId) await deleteAvatarImage(uploadedFileId).catch(() => null);
    if (error.status) return res.status(error.status).json({ message: error.message });
    next(error);
  }
});

router.delete("/me/avatar", protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    const previousFileId = user.avatarFileId;
    user.avatarFileId = null;
    user.avatar = null;
    await user.save();
    await deleteAvatarImage(previousFileId).catch((error) => console.error("Profile image cleanup failed:", error.message));
    res.json({ avatar: null });
  } catch (error) { next(error); }
});

/**
 * GET PROFILE
 */
router.get("/me", protect, async (req, res, next) => {
  try {
    const existing = await User.findById(req.user.id);
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }
    const stale =
      !existing.cinephileScoreUpdatedAt ||
      Date.now() - new Date(existing.cinephileScoreUpdatedAt).getTime() > SCORE_TTL_MS;
    if (stale) {
      await refreshCinephileScore(existing).catch(() => null);
    }
    const user = await loadSafeUser(req.user.id);
    res.json(serializeUser(user));
  } catch (err) {
    next(err);
  }
});

/**
 * UPDATE BASIC PROFILE
 */
router.patch("/me", protect, async (req, res, next) => {
  try {
    const { name, bio, location, topGenres, topActors } = req.body;
    const user = await getUserOr404(req.user.id, res);
    if (!user) return;

    if (name !== undefined) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (location !== undefined) user.location = location;
    if (topGenres !== undefined) user.topGenres = normalizeStringList(topGenres).slice(0, 5);
    if (topActors !== undefined) user.topActors = normalizeActors(topActors).slice(0, 5);

    await user.save();

    const updated = await loadSafeUser(req.user.id);
    res.json(serializeUser(updated));
  } catch (err) {
    next(err);
  }
});

/**
 * UPDATE THE USER'S RANKED TOP FIVE MOVIES
 */
router.put("/me/top-movies", protect, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body.topMovies) || req.body.topMovies.length !== 5) {
      return res.status(400).json({ message: "Choose exactly five titles for your Top 5 list" });
    }

    const topMovies = normalizeMovies(req.body.topMovies);
    const identities = topMovies.map((movie) => `${movie.type}:${movie.tvdbId}`);
    if (
      topMovies.length !== 5 ||
      topMovies.some((movie) => !Number.isSafeInteger(movie.tvdbId) || movie.tvdbId < 1 || !movie.title) ||
      new Set(identities).size !== 5
    ) {
      return res.status(400).json({ message: "Top 5 titles must have valid, unique catalog IDs" });
    }

    const user = await getUserOr404(req.user.id, res);
    if (!user) return;
    user.topMovies = topMovies;
    await user.save();
    await recordActivity(user, { streak: false });

    const updated = await loadSafeUser(req.user.id);
    res.json(serializeUser(updated));
  } catch (err) {
    next(err);
  }
});

/**
 * SAVE ONBOARDING PREFERENCES
 */
router.put("/onboarding", protect, async (req, res, next) => {
  try {
    const user = await getUserOr404(req.user.id, res);
    if (!user) return;

    Object.assign(user, buildOnboardingFields(req.body));
    await recordActivity(user);

    await Promise.all(
      (user.topMovies || []).map((movie) =>
        recordUserRating({
          userId: user._id,
          title: movie.title,
          rating: 5,
          source: "onboarding"
        }).catch(() => null)
      )
    );

    const updated = await loadSafeUser(req.user.id);
    res.json(serializeUser(updated));
  } catch (err) {
    next(err);
  }
});

router.get("/friend-requests", protect, async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const requests = await FriendRequest.find({ status: "pending", $or: [{ requesterId: userId }, { recipientId: userId }] })
      .populate("requesterId", "name username avatar bio")
      .populate("recipientId", "name username avatar bio")
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      incoming: requests.filter((request) => String(request.recipientId?._id) === String(userId)),
      outgoing: requests.filter((request) => String(request.requesterId?._id) === String(userId))
    });
  } catch (err) {
    next(err);
  }
});

router.post("/friend-requests/:targetId", protect, async (req, res, next) => {
  try {
    const requesterId = String(req.user.id);
    const recipientId = String(req.params.targetId);
    if (!mongoose.isValidObjectId(recipientId) || requesterId === recipientId) {
      return res.status(400).json({ message: "Invalid connection recipient" });
    }

    const [requester, recipient] = await Promise.all([
      User.findById(requesterId).select("name friends"),
      User.findById(recipientId).select("name friends")
    ]);
    if (!requester) return res.status(404).json({ message: "Requesting user not found" });
    if (!recipient) return res.status(404).json({ message: "User not found" });
    if (requester.friends.some((id) => String(id) === recipientId)) {
      return res.status(409).json({ message: "Already connected" });
    }

    const pairKey = friendPairKey(requesterId, recipientId);
    const session = await mongoose.startSession();
    let request;
    try {
      await session.withTransaction(async () => {
        const existing = await FriendRequest.findOne({ pairKey }).session(session);
        if (existing?.status === "accepted") {
          const error = new Error("Already connected");
          error.status = 409;
          throw error;
        }
        if (existing?.status === "pending") {
          const error = new Error(String(existing.requesterId) === requesterId
            ? "Friend request already pending"
            : "This person has already sent you a request. Accept or reject it from notifications.");
          error.status = 409;
          throw error;
        }
        if (existing) {
          existing.requesterId = requesterId;
          existing.recipientId = recipientId;
          existing.status = "pending";
          existing.respondedAt = null;
          request = await existing.save({ session });
        } else {
          [request] = await FriendRequest.create([{
            pairKey,
            requesterId,
            recipientId,
            status: "pending"
          }], { session });
        }

        await User.updateOne({ _id: recipientId }, { $addToSet: { pendingRequests: requesterId } }, { session });
        await Notification.updateMany(
          { userId: recipientId, requestId: request._id, read: false },
          { $set: { read: true } },
          { session }
        );
        await User.updateOne({ _id: recipientId }, { $inc: { unreadCount: 1 } }, { session });
        await Notification.create([{
          userId: recipientId,
          actorId: requesterId,
          requestId: request._id,
          type: "friend_request",
          title: "Friend request",
          text: `${requester.name} sent you a friend request.`
        }], { session });
      });
    } finally {
      await session.endSession();
    }

    res.status(201).json({ message: "Friend request sent", requestId: String(request._id) });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "A connection request already exists" });
    if (err.status) return res.status(err.status).json({ message: err.message });
    next(err);
  }
});

const respondToFriendRequest = async (req, res, next, decision) => {
  const session = await mongoose.startSession();
  try {
    const recipientId = String(req.user.id);
    let requesterId;
    let requesterName = "A cinephile";
    await session.withTransaction(async () => {
      const request = await FriendRequest.findOneAndUpdate(
        { _id: req.params.requestId, recipientId, status: "pending" },
        { $set: { status: decision, respondedAt: new Date() } },
        { new: true, session }
      );
      if (!request) {
        const error = new Error("Pending friend request not found");
        error.status = 404;
        throw error;
      }
      requesterId = String(request.requesterId);

      if (decision === "accepted") {
        const [recipient, requester] = await Promise.all([
          User.findById(recipientId).session(session),
          User.findById(requesterId).session(session)
        ]);
        if (!recipient || !requester) {
          const error = new Error("Requesting user no longer exists");
          error.status = 404;
          throw error;
        }
        requesterName = requester.name || requesterName;
        recipient.friends.addToSet(requesterId);
        requester.friends.addToSet(recipientId);
        recipient.pendingRequests.pull(requesterId);
        requester.pendingRequests.pull(recipientId);
        await Promise.all([
          recipient.save({ session }),
          requester.save({ session })
        ]);
      } else {
        await User.updateOne({ _id: recipientId }, { $pull: { pendingRequests: requesterId } }, { session });
      }

      const readResult = await Notification.updateMany(
        { userId: recipientId, requestId: request._id, read: false },
        { $set: { read: true } },
        { session }
      );
      if (readResult.modifiedCount) {
        await User.updateOne({ _id: recipientId }, { $inc: { unreadCount: -readResult.modifiedCount } }, { session });
      }

      if (decision === "accepted") {
        await Notification.create([{
          userId: requesterId,
          actorId: recipientId,
          requestId: request._id,
          type: "connect",
          title: "Request accepted",
          text: `${requesterName} accepted your connection request.`
        }], { session });
        await User.updateOne({ _id: requesterId }, { $inc: { unreadCount: 1 } }, { session });
      }
    });
    res.json({ message: decision === "accepted" ? "Request accepted; you are now connected" : "Request rejected" });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    next(err);
  } finally {
    await session.endSession();
  }
};

router.post("/friend-requests/:requestId/accept", protect, (req, res, next) =>
  respondToFriendRequest(req, res, next, "accepted"));
router.post("/friend-requests/:requestId/reject", protect, (req, res, next) =>
  respondToFriendRequest(req, res, next, "rejected"));

router.delete("/friend-requests/:requestId", protect, async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const requesterId = String(req.user.id);
    await session.withTransaction(async () => {
      const request = await FriendRequest.findOneAndUpdate(
        { _id: req.params.requestId, requesterId, status: "pending" },
        { $set: { status: "canceled", respondedAt: new Date() } },
        { new: true, session }
      );
      if (!request) {
        const error = new Error("Pending friend request not found");
        error.status = 404;
        throw error;
      }
      await User.updateOne({ _id: request.recipientId }, { $pull: { pendingRequests: requesterId } }, { session });
      const readResult = await Notification.updateMany(
        { userId: request.recipientId, requestId: request._id, read: false },
        { $set: { read: true } },
        { session }
      );
      if (readResult.modifiedCount) {
        await User.updateOne({ _id: request.recipientId }, { $inc: { unreadCount: -readResult.modifiedCount } }, { session });
      }
    });
    res.json({ message: "Friend request canceled" });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    next(err);
  } finally {
    await session.endSession();
  }
});

router.post("/connect/:id", protect, (_req, res) =>
  res.status(410).json({ message: "Direct connections are disabled. Send a friend request instead." }));

/**
 * FOLLOW USER
 */
router.post("/follow/:id", protect, async (req, res, next) => {
  try {
    const userId = String(req.user.id);
    const targetId = String(req.params.id);

    if (userId === targetId) {
      return res.status(400).json({ message: "Cannot follow yourself" });
    }

    const user = await User.findById(userId);
    const target = await User.findById(targetId);

    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!user.following.map(String).includes(targetId)) {
      user.following.push(targetId);
    }

    if (!target.followers.map(String).includes(userId)) {
      target.followers.push(userId);
    }

    await Promise.all([
      recordActivity(user, { streak: false }),
      target.save().then(() => refreshCinephileScore(target).catch(() => null))
    ]);

    await createNotification({
      userId: target._id,
      type: "follow",
      title: "New follower",
      text: `${user.name} started following you.`
    }).catch(() => null);

    res.json({ message: "Followed user" });
  } catch (err) {
    next(err);
  }
});

/**
 * LIKE MOVIE / SERIES
 */
router.post("/like", protect, async (req, res, next) => {
  try {
    const { tvdbId, title, type, image = "", toggle } = req.body;

    if (!tvdbId || !title || !type) {
      return res.status(400).json({ message: "tvdbId, title, type required" });
    }

    const user = await User.findById(req.user.id);
    const sameMovie = (item) => Number(item.tvdbId) === Number(tvdbId) && item.type === type;
    const alreadyLiked = user.favoriteMovies.some(sameMovie);

    if (toggle && alreadyLiked) {
      user.favoriteMovies = user.favoriteMovies.filter((item) => !sameMovie(item));
      await removeLikeRating({
        userId: user._id,
        title,
        movieId: tvdbId
      }).catch(() => null);
      await recordActivity(user);
      return res.json({ message: "Unliked", title, liked: false });
    }

    if (!alreadyLiked) {
      user.favoriteMovies.push({ tvdbId, title, type, image });
    }

    await recordUserRating({
      userId: user._id,
      title,
      movieId: tvdbId,
      rating: 5,
      source: "like"
    }).catch(() => null);

    await recordActivity(user);
    res.json({ message: "Liked", title, liked: true });
  } catch (err) {
    next(err);
  }
});

/**
 * ADD TO WATCHLIST
 */
router.post("/watchlist", protect, async (req, res, next) => {
  try {
    const { tvdbId, title, type, image = "", toggle } = req.body;

    if (!userFieldsValid(tvdbId, title, type, res)) return;

    const user = await User.findById(req.user.id);
    const sameMovie = (item) => Number(item.tvdbId) === Number(tvdbId) && item.type === type;
    const alreadyInWatchlist = user.watchlist.some(sameMovie);

    if (toggle && alreadyInWatchlist) {
      user.watchlist = user.watchlist.filter((item) => !sameMovie(item));
      await recordActivity(user);
      return res.json({ message: "Removed from watchlist", title, watchlist: false });
    }

    if (!alreadyInWatchlist) {
      user.watchlist.push({ tvdbId, title, type, image });
    }

    await recordActivity(user);
    res.json({ message: "Added to watchlist", title, watchlist: true });
  } catch (err) {
    next(err);
  }
});

/**
 * RATE MOVIE
 */
router.post("/rate", protect, async (req, res, next) => {
  try {
    const { tvdbId, title, type, image = "", rating } = req.body;

    if (rating < 0 || rating > 10) {
      return res.status(400).json({ message: "Rating must be 0–10" });
    }

    const user = await User.findById(req.user.id);

    user.ratings = user.ratings.filter((r) => r.tvdbId !== tvdbId);
    user.ratings.push({ tvdbId, title, type, image, rating });

    await recordUserRating({
      userId: user._id,
      title,
      rating,
      source: "rate"
    }).catch(() => null);

    await recordActivity(user);
    res.json({ message: "Rated", title, rating });
  } catch (err) {
    next(err);
  }
});

/**
 * ADD REVIEW
 */
router.post("/review", protect, async (req, res, next) => {
  try {
    const { tvdbId, title, type, image = "", content, rating } = req.body;

    if (!tvdbId || !title || !type || !content) {
      return res.status(400).json({ message: "tvdbId, title, type, content required" });
    }

    const user = await User.findById(req.user.id);

    user.reviews = user.reviews.filter((r) => r.tvdbId !== tvdbId);
    user.reviews.push({ tvdbId, title, type, image, content, rating });

    if (rating != null) {
      await recordUserRating({
        userId: user._id,
        title,
        rating,
        source: "review"
      }).catch(() => null);
    }

    await recordActivity(user);
    res.json({ message: "Review saved", title });
  } catch (err) {
    next(err);
  }
});

/**
 * TRACK RECENTLY VIEWED
 */
const setWatchedStatus = async (req, res, next) => {
  try {
    const { tvdbId, title, type, director = "", image = "", toggle } = req.body;

    if (!userFieldsValid(tvdbId, title, type, res)) return;

    const user = await User.findById(req.user.id);
    const mediaType = type === "series" || type === "tv" ? "series" : "movie";
    const sameMovie = (item) => Number(item.tvdbId) === Number(tvdbId) && (item.type === "series" || item.type === "tv" ? "series" : "movie") === mediaType;
    if (user.watchCountsVersion !== 1) {
      const existing = new Map();
      for (const item of [...(user.watchedMovies || []), ...(user.recentlyViewed || [])]) {
        const normalizedType = item.type === "series" || item.type === "tv" ? "series" : "movie";
        existing.set(`${normalizedType}:${Number(item.tvdbId)}`, normalizedType);
      }
      user.moviesWatched = [...existing.values()].filter((itemType) => itemType === "movie").length;
      user.seriesWatched = [...existing.values()].filter((itemType) => itemType === "series").length;
      user.watchCountsVersion = 1;
    }
    const alreadyWatched = user.watchedMovies.some(sameMovie) || user.recentlyViewed.some(sameMovie);

    if (toggle && alreadyWatched) {
      user.watchedMovies = user.watchedMovies.filter((item) => !sameMovie(item));
      user.recentlyViewed = user.recentlyViewed.filter((item) => !sameMovie(item));
      const counter = mediaType === "series" ? "seriesWatched" : "moviesWatched";
      user[counter] = Math.max(0, (user[counter] || 0) - 1);
      await recordActivity(user);
      return res.json({ message: "Removed from watched", title, watched: false });
    }

    if (alreadyWatched) {
      await recordActivity(user);
      return res.json({ message: "Already watched", title, watched: true });
    }

    user.watchedMovies.unshift({ tvdbId, title, type: mediaType, director, image, watchedAt: new Date() });
    user.watchedMovies = user.watchedMovies.slice(0, 500);
    const counter = mediaType === "series" ? "seriesWatched" : "moviesWatched";
    user[counter] = (user[counter] || 0) + 1;

    await recordActivity(user);
    res.json({ message: "Marked watched", title, watched: true });
  } catch (err) {
    next(err);
  }
};

router.post("/watched", protect, setWatchedStatus);
// Keep the old endpoint working for already deployed clients.
router.post("/recently-viewed", protect, setWatchedStatus);

/**
 * CREATE COLLECTION
 */
router.post("/collections", protect, async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const { description, movies } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Collection name required" });
    }
    if (name.length > 80) {
      return res.status(400).json({ message: "Collection name must be 80 characters or fewer" });
    }

    const user = await User.findById(req.user.id);

    user.collections.push({
      name,
      description: description || "",
      movies: (movies || []).map((movie) => ({ ...movie, image: movie.image || movie.poster || "" }))
    });

    await user.save();

    await recordActivity(user);

    res.status(201).json({ message: "Collection created", name });
  } catch (err) {
    next(err);
  }
});

router.patch("/collections/:collectionId", protect, async (req, res, next) => {
  try {
    const user = await getUserOr404(req.user.id, res);
    if (!user) return;
    const collection = user.collections.id(req.params.collectionId);
    if (!collection) return res.status(404).json({ message: "Collection not found" });
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ message: "Collection name required" });
      if (name.length > 80) return res.status(400).json({ message: "Collection name must be 80 characters or fewer" });
      collection.name = name;
    }
    if (req.body.description !== undefined) collection.description = String(req.body.description);
    if (req.body.movies !== undefined) collection.movies = req.body.movies.map((movie) => ({ ...movie, image: movie.image || movie.poster || "" }));
    await user.save();
    res.json(serializeUser(user));
  } catch (err) { next(err); }
});

router.delete("/collections/:collectionId", protect, async (req, res, next) => {
  try {
    const user = await getUserOr404(req.user.id, res);
    if (!user) return;
    const collection = user.collections.id(req.params.collectionId);
    if (!collection) return res.status(404).json({ message: "Collection not found" });
    await collection.deleteOne();
    await user.save();
    res.json(serializeUser(user));
  } catch (err) { next(err); }
});

/**
 * UPDATE NOTIFICATION PREFERENCES
 */
router.patch("/notifications", protect, async (req, res, next) => {
  try {
    const { unreadCount, notificationPreferences } = req.body;
    const user = await getUserOr404(req.user.id, res);
    if (!user) return;

    if (unreadCount !== undefined) user.unreadCount = unreadCount;

    if (notificationPreferences) {
      user.notificationPreferences = {
        ...user.notificationPreferences,
        ...notificationPreferences
      };
    }

    await user.save();

    const updated = await loadSafeUser(req.user.id);
    res.json(serializeUser(updated));
  } catch (err) {
    next(err);
  }
});

/** Legacy client-trusted quiz/battle writes are disabled. Use /api/activities. */
router.post("/activity", protect, (_req, res) => {
  res.status(410).json({ message: "Submit a response to an active activity instead." });
});

function userFieldsValid(tvdbId, title, type, res) {
  if (!tvdbId || !title || !["movie", "series", "tv"].includes(type)) {
    res.status(400).json({ message: "tvdbId, title, type required" });
    return false;
  }
  return true;
}

export default router;
