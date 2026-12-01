import mongoose from "mongoose";

const choiceSchema = new mongoose.Schema({
  id: { type: String, required: true },
  label: { type: String, required: true, trim: true },
  image: { type: String, default: "" },
  tvdbId: { type: Number, default: null },
  voteCount: { type: Number, default: 0, min: 0 }
}, { _id: false });

const activityChallengeSchema = new mongoose.Schema({
  type: { type: String, enum: ["quiz", "battle"], required: true },
  periodKey: { type: String, required: true },
  status: { type: String, enum: ["active", "closed"], default: "active", index: true },
  prompt: { type: String, required: true, trim: true },
  choices: { type: [choiceSchema], validate: (choices) => choices.length >= 2 },
  correctChoiceId: { type: String, default: null, select: false },
  startsAt: { type: Date, required: true, index: true },
  endsAt: { type: Date, required: true, index: true },
  contentSource: { type: String, required: true },
  sourceUrl: { type: String, default: "" },
  totalVotes: { type: Number, default: 0, min: 0 }
}, { timestamps: true });

activityChallengeSchema.index({ type: 1, periodKey: 1 }, { unique: true });
activityChallengeSchema.index({ status: 1, endsAt: 1 });

export default mongoose.model("ActivityChallenge", activityChallengeSchema);
