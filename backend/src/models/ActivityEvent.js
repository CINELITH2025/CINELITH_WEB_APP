import mongoose from "mongoose";

const activityEventSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  eventType: { type: String, required: true, trim: true, maxlength: 48 },
  challengeId: { type: mongoose.Schema.Types.ObjectId, ref: "ActivityChallenge", default: null },
  entityType: { type: String, default: null, maxlength: 48 },
  entityId: { type: String, default: null, maxlength: 128 },
  selectedChoiceId: { type: String, default: null },
  isCorrect: { type: Boolean, default: null },
  occurredAt: { type: Date, default: Date.now, immutable: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: () => ({}) }
}, { timestamps: { createdAt: false, updatedAt: false } });

activityEventSchema.index({ userId: 1, occurredAt: -1, _id: -1 });
activityEventSchema.index({ eventType: 1, occurredAt: -1 });
activityEventSchema.index({ challengeId: 1, occurredAt: -1 });
activityEventSchema.index({ entityType: 1, entityId: 1, occurredAt: -1 });
activityEventSchema.index(
  { userId: 1, challengeId: 1 },
  { unique: true, partialFilterExpression: { challengeId: { $type: "objectId" } } }
);

export default mongoose.model("ActivityEvent", activityEventSchema);
