// כל המיילים של האתר יוצאים מכאן. שתי דרכים:
// 1. MAIL_URL ו-MAIL_KEY: פנייה לסקריפט ב-Google (backend/mail-script). עובד גם בענן שחוסם SMTP.
// 2. EMAIL_USER ו-EMAIL_PASS: שליחה ישירה דרך Gmail, כמו במחשב.
const nodemailer = require("nodemailer");

const SEND_TIMEOUT = 30 * 1000;

function mailError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// גרסת טקסט למי שלא מציג HTML. הכתובות נשארות, כי בלעדיהן אי אפשר להשתמש במייל
const htmlToText = (html) =>
  html
    .replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs, "$2: $1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code))
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();

async function sendWithScript({ to, subject, html, attachments = [] }) {
  const response = await fetch(process.env.MAIL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(SEND_TIMEOUT),
    body: JSON.stringify({
      key: process.env.MAIL_KEY,
      to,
      subject,
      html,
      text: htmlToText(html),
      attachments: attachments.map(({ filename, content }) => ({ filename, base64: content.toString("base64") })),
    }),
  });
  // הסקריפט עונה 200 גם כשלא שלח, ולכן בודקים את התשובה עצמה
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) throw mailError("MAIL_SCRIPT_FAILED", "The mail script did not send the message");
}

async function sendMail(message) {
  if (process.env.MAIL_URL && process.env.MAIL_KEY) return sendWithScript(message);
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw mailError("EMAIL_NOT_CONFIGURED", "Email is not configured");
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  return transporter.sendMail({ from: process.env.EMAIL_USER, ...message });
}

module.exports = { sendMail };
