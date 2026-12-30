const { rateLimit } = require("express-rate-limit");

const LOCKED = 423;

// מגביל ניחוש של קוד הכניסה. רק קוד שגוי נספר
const guessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.CODE_RATE_LIMIT) || 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (req, res) => res.statusCode !== LOCKED,
  message: { message: "יותר מדי ניסיונות. נסה שוב בעוד 15 דקות." },
});

// פתוח גם כשהחנות סגורה, כדי שמנהל לא יינעל בחוץ: שם החנות והלוגו, כניסה, איפוס סיסמה וממשק הניהול.
// כניסה בלי קוד לא פותחת את החנות, כי כל שאר המסלולים עדיין דורשים אותו
const isAlwaysOpen = (path) =>
  path === "/" || path === "/api/logo" || path === "/login" || path === "/api/forgot-password" ||
  path.startsWith("/api/reset-password/") || path.startsWith("/api/admin/");

// כשהמנהל סגר את החנות, כל בקשה אחרת חייבת לכלול את קוד הכניסה שלה
function requireStoreCode(req, res, next) {
  const { is_locked, access_code } = req.store;
  if (!is_locked || isAlwaysOpen(req.path)) return next();

  const refuse = () => res.status(LOCKED).json({ message: "החנות סגורה. צריך קוד כניסה", code: "STORE_LOCKED" });
  const code = req.get("X-Store-Code");
  if (!code) return refuse();
  return guessLimiter(req, res, () => (code === access_code ? next() : refuse()));
}

module.exports = { requireStoreCode };
