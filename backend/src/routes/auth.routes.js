import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createHmac, randomInt, timingSafeEqual } from "crypto";
import User from "../models/User.js";
import PendingRegistration from "../models/PendingRegistration.js";
import { serializeUser } from "../utils/user.serializer.js";
import { refreshCinephileScore } from "../services/cinephile-score.service.js";
import { sendVerificationCode } from "../services/email.service.js";

const router = express.Router();

const signToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "7d" });

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
const normalizeUsername = (username) => String(username || "").trim().replace(/^@/, "").toLowerCase();
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const codeHash = (email, code) => createHmac("sha256", process.env.JWT_SECRET)
  .update(`${email}:${code}`)
  .digest("hex");
const codeMatches = (email, code, expected) => {
  const actualBuffer = Buffer.from(codeHash(email, code), "hex");
  const expectedBuffer = Buffer.from(expected || "", "hex");
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
};
const createCode = () => String(randomInt(100000, 1000000));
const isLocalAuthEmailTestMode = () =>
  process.env.AUTH_EMAIL_TEST_MODE === "true" &&
  ["development", "test"].includes(process.env.NODE_ENV) &&
  !process.env.VERCEL &&
  !process.env.VERCEL_ENV;

const registrationInput = (body) => {
  const name = String(body.name || "").trim();
  const email = normalizeEmail(body.email);
  const username = normalizeUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const bio = String(body.bio || "").trim();

  if (name.length < 1 || name.length > 80) return { error: "Name must be between 1 and 80 characters" };
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address" };
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return { error: "Username must be 3–24 characters using letters, numbers, and underscores" };
  if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) return { error: "Password must be at least 12 characters and no more than 72 bytes" };
  if (bio.length > 500) return { error: "Bio must be 500 characters or fewer" };
  return { value: { name, email, username, password, bio } };
};

/* =====================
   REGISTER (includes onboarding)
===================== */
router.post("/register", async (req, res, next) => {
  try {
    const parsed = registrationInput(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const { name, email, username, password, bio } = parsed.value;

    const [existingEmail, existingUsername, existingPending] = await Promise.all([
      User.findOne({ email: new RegExp(`^${escapeRegex(email)}$`, "i") }).select("_id"),
      User.findOne({ username: new RegExp(`^${escapeRegex(username)}$`, "i") }).select("_id"),
      PendingRegistration.findOne({
        $or: [
          { email: new RegExp(`^${escapeRegex(email)}$`, "i") },
          { username: new RegExp(`^${escapeRegex(username)}$`, "i") }
        ]
      }).select("email username")
    ]);
    if (existingEmail) return res.status(409).json({ message: "Email already registered" });
    if (existingUsername) return res.status(409).json({ message: "Username already taken" });
    if (
      normalizeEmail(existingPending?.email) === email &&
      normalizeUsername(existingPending?.username) === username
    ) {
      return res.status(202).json({ message: "Registration is waiting for email verification", email });
    }
    if (existingPending) return res.status(409).json({ message: "Username is already reserved by a pending registration" });

    const code = createCode();
    const now = new Date();
    const pending = await PendingRegistration.create({
      name,
      email,
      username,
      password: await bcrypt.hash(password, 12),
      bio,
      verificationHash: codeHash(email, code),
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      resendAfter: new Date(now.getTime() + 60 * 1000),
      attempts: 0
    });

    const emailTestMode = isLocalAuthEmailTestMode();
    try {
      if (!emailTestMode) await sendVerificationCode(email, code);
    } catch (mailError) {
      await PendingRegistration.deleteOne({ _id: pending._id });
      console.error("REGISTRATION EMAIL DELIVERY ERROR:", mailError.message);
      return res.status(503).json({ message: "We could not send the verification email. Please try again later." });
    }

    res.status(202).json({
      message: emailTestMode ? "Local test verification code generated" : "Verification code sent",
      email,
      ...(emailTestMode ? { testVerificationCode: code } : {})
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Email or username is already in use" });
    next(err);
  }
});

router.get("/username-availability", async (req, res, next) => {
  try {
    const username = normalizeUsername(req.query.username);
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return res.status(400).json({ available: false, message: "Username must be 3–24 characters using letters, numbers, and underscores" });
    }
    const pattern = new RegExp(`^${escapeRegex(username)}$`, "i");
    const [user, pending] = await Promise.all([
      User.exists({ username: pattern }),
      PendingRegistration.exists({ username: pattern })
    ]);
    res.json({ available: !user && !pending });
  } catch (err) {
    next(err);
  }
});

router.post("/register/resend", async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address" });
    }
    const pending = await PendingRegistration.findOne({ email });
    if (!pending) return res.status(404).json({ message: "No pending registration found" });
    if (pending.expiresAt <= new Date()) {
      await pending.deleteOne();
      return res.status(400).json({ message: "Verification expired. Please sign up again." });
    }
    if (pending.resendAfter > new Date()) {
      return res.status(429).json({ message: "Please wait before requesting another code" });
    }

    const code = createCode();
    const emailTestMode = isLocalAuthEmailTestMode();
    pending.verificationHash = codeHash(email, code);
    pending.expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    pending.resendAfter = new Date(Date.now() + 60 * 1000);
    pending.attempts = 0;
    await pending.save();
    if (!emailTestMode) await sendVerificationCode(email, code);
    res.json({
      message: emailTestMode ? "Local test verification code generated" : "A new verification code was sent",
      ...(emailTestMode ? { testVerificationCode: code } : {})
    });
  } catch (err) {
    console.error("REGISTRATION OTP RESEND ERROR:", err.message);
    res.status(503).json({ message: "We could not send the verification email. Please try again later." });
  }
});

router.post("/verify-registration", async (req, res, next) => {
  const email = normalizeEmail(req.body.email);
  const code = String(req.body.code || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ message: "Enter the email address and its six-digit verification code" });
  }

  try {
    const pending = await PendingRegistration.findOne({ email });
    if (!pending) return res.status(404).json({ message: "No pending registration found" });
    if (pending.expiresAt <= new Date()) return res.status(400).json({ message: "Verification code expired. Request a new one." });
    if (pending.attempts >= 5) return res.status(429).json({ message: "Too many incorrect codes. Request a new code." });
    if (!codeMatches(email, code, pending.verificationHash)) {
      await PendingRegistration.updateOne(
        { _id: pending._id, attempts: { $lt: 5 } },
        { $inc: { attempts: 1 } }
      );
      return res.status(400).json({ message: "Invalid verification code" });
    }

    const session = await mongoose.startSession();
    let userId;
    try {
      await session.withTransaction(async () => {
        const current = await PendingRegistration.findOne({ email }).session(session);
        if (!current || current.expiresAt <= new Date() || current.attempts >= 5 || !codeMatches(email, code, current.verificationHash)) {
          const error = new Error("Verification code is invalid or expired");
          error.status = 400;
          throw error;
        }
        const [user] = await User.create([{
          name: current.name,
          email: current.email,
          username: current.username,
          password: current.password,
          bio: current.bio,
          avatar: null,
          emailVerified: true,
          onboardingCompleted: false
        }], { session });
        userId = user._id;
        await PendingRegistration.deleteOne({ _id: current._id }, { session });
      });
    } finally {
      await session.endSession();
    }

    const safeUser = await User.findById(userId).select("-password").lean();
    res.status(201).json({
      message: "Email verified and account created",
      token: signToken(userId),
      user: serializeUser(safeUser)
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    if (err.code === 11000) return res.status(409).json({ message: "Email or username is already in use" });
    next(err);
  }
});

/* =====================
   LOGIN
===================== */
router.post("/login", async (req, res) => {
  try {
    const identifier = String(req.body.identifier ?? req.body.email ?? req.body.username ?? "").trim();
    const { password } = req.body;
    if (!identifier || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Email or username and password are required" });
    }

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const normalizedIdentifier = isEmail ? normalizeEmail(identifier) : normalizeUsername(identifier);
    if (!isEmail && !/^[a-z0-9_]{3,24}$/.test(normalizedIdentifier)) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    const field = isEmail ? "email" : "username";
    const user = await User.findOne({
      [field]: new RegExp(`^${escapeRegex(normalizedIdentifier)}$`, "i")
    });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    if (user.emailVerified === false) {
      return res.status(403).json({ message: "Verify your email before signing in" });
    }

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    await refreshCinephileScore(user).catch(() => null);

    const safeUser = await User.findById(user._id)
      .select("-password")
      .populate("friends", "name email avatar bio")
      .lean();

    res.json({
      token: signToken(user._id),
      user: serializeUser(safeUser)
    });
  } catch (err) {
    console.error("LOGIN ERROR:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
