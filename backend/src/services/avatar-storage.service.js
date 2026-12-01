import mongoose from "mongoose";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export const MAX_AVATAR_BYTES = 512 * 1024;
const BUCKET_NAME = "avatars";
const MIME_TYPES = new Map([
  ["image/jpeg", { extension: "jpg", matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff }],
  ["image/png", { extension: "png", matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
  ["image/webp", { extension: "webp", matches: (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" }]
]);

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET_NAME });

export const decodeAvatarDataUrl = (value) => {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(value || ""));
  if (!match) {
    const error = new Error("Choose a JPEG, PNG, or WebP image.");
    error.status = 400;
    throw error;
  }
  const [, mimeType, encoded] = match;
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.length > MAX_AVATAR_BYTES) {
    const error = new Error("Profile images must be smaller than 512 KB.");
    error.status = 413;
    throw error;
  }
  if (bytes.toString("base64") !== encoded || !MIME_TYPES.get(mimeType).matches(bytes)) {
    const error = new Error("The selected file is not a valid image of that type.");
    error.status = 400;
    throw error;
  }
  return { bytes, mimeType, extension: MIME_TYPES.get(mimeType).extension };
};

export const saveAvatarImage = async ({ userId, imageData }) => {
  const { bytes, mimeType, extension } = decodeAvatarDataUrl(imageData);
  const upload = bucket().openUploadStream(`avatar-${String(userId)}.${extension}`, {
    contentType: mimeType,
    metadata: { userId: String(userId), purpose: "profile-avatar" }
  });
  await pipeline(Readable.from(bytes), upload);
  return { fileId: upload.id, mimeType };
};

export const deleteAvatarImage = async (fileId) => {
  if (!fileId || !mongoose.isValidObjectId(fileId)) return;
  try {
    await bucket().delete(new mongoose.mongo.ObjectId(String(fileId)));
  } catch (error) {
    if (error.code !== "ENOENT" && !String(error.message || "").includes("FileNotFound")) throw error;
  }
};

export const getAvatarBucket = () => bucket();
