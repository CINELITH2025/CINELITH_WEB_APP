import mongoose from "mongoose";

const movieCommentSchema = new mongoose.Schema(
  {
    movieId: { type: Number, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, required: true },
    avatar: { type: String, default: "/images/avatar-placeholder.svg" },
    text: { type: String, required: true, maxlength: 2000 },
    likes: { type: Number, default: 0 },
    likedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "MovieComment", default: null, index: true }
  },
  { timestamps: true }
);

export default mongoose.model("MovieComment", movieCommentSchema);
