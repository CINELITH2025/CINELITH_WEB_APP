import mongoose from "mongoose";

const friendRequestSchema = new mongoose.Schema(
  {
    pairKey: { type: String, required: true, unique: true },
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: ["pending", "accepted", "rejected", "canceled"], required: true, default: "pending", index: true },
    respondedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const friendPairKey = (userA, userB) =>
  [String(userA), String(userB)].sort().join(":");

friendRequestSchema.index({ requesterId: 1, status: 1, createdAt: -1 });
friendRequestSchema.index({ recipientId: 1, status: 1, createdAt: -1 });

export default mongoose.model("FriendRequest", friendRequestSchema);
