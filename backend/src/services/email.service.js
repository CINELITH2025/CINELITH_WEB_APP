import nodemailer from "nodemailer";
import { Resend } from "resend";

const escapeHtml = (value) => String(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#039;");

export const sendVerificationCode = async (email, code) => {
  const subject = `${code} is your CINELITH verification code`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;background:#090909;color:#fff;border:1px solid #333;border-radius:16px"><h2 style="color:#F5BF26">Verify your CINELITH email</h2><p>Enter this code to finish creating your account:</p><p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#F5BF26">${escapeHtml(code)}</p><p>This code expires in 10 minutes and can only be used once.</p><p>If you did not request this, ignore this email.</p></div>`;

  if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || "CINELITH <team@cinelith.com>",
      to: email,
      subject,
      html
    });
    if (!error) return;
    if (!(process.env.EMAIL_USER && process.env.EMAIL_PASS)) {
      throw new Error(error.message || "Verification email could not be sent");
    }
  }

  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number.parseInt(process.env.SMTP_PORT || "587", 10),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
    });
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `CINELITH <${process.env.EMAIL_USER}>`,
      to: email,
      subject,
      html
    });
    return;
  }

  throw new Error("Email delivery is not configured");
};
