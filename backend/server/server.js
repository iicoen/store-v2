// נקודת הכניסה של השרת: הגדרות כלליות וחיבור קובצי המסלולים מתוך routes
const path = require("path");
// חייב להיות ראשון, כי שאר הקבצים קוראים את ההגדרות בזמן הטעינה
require("dotenv").config({ path: path.join(__dirname, "process.env") });

const express = require("express");
const cors = require("cors");
const db = require("./config/database");
const { createAuthLimiter } = require("./middlewares/rateLimit");
const { resolveStore } = require("./middlewares/store");
const { requireStoreCode } = require("./middlewares/storeAccess");

const app = express();
const port = process.env.PORT || 3001;

// בלי CORS_ORIGIN כל הדומיינים מורשים
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()) : true,
}));
// עדכון מלאי מקובץ שולח הרבה שורות, ולכן רק שם מותרת בקשה גדולה
app.use("/stores/:storeSlug/api/admin/products/import", express.json({ limit: "1mb" }));
// לוגו נשלח כטקסט, שגדול בשליש מהקובץ
app.use("/stores/:storeSlug/api/admin/design", express.json({ limit: "300kb" }));
app.use(express.json());

// בענן יש שרתי ביניים לפני השרת. TRUST_PROXY הוא המספר שלהם, וכך מזהים את כתובת הלקוח.
// מספר נמוך מדי מאחד גולשים שונים, ומספר גבוה מדי מאפשר לזייף כתובת
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

// שירות הענן בודק כאן שהשרת חי. בלי פנייה למסד, כדי לא לבזבז את המכסה שלו
app.get("/health", (req, res) => res.json({ ok: true }));

// כל המסלולים של חנות נמצאים תחת /stores/<שם החנות>
const storeRouter = express.Router();
app.use("/stores/:storeSlug", resolveStore, storeRouter);

// חנות סגורה: הבדיקה לפני כל המסלולים, כדי שמסלול חדש ייחסם מעצמו
storeRouter.use(requireStoreCode);

storeRouter.get("/", (req, res) => {
  const { slug, store_name, demo_notice, is_locked, theme, accent_color, logo_version } = req.store;
  res.json({ slug, store_name, demo_notice: Boolean(demo_notice), is_locked: Boolean(is_locked), theme, accent_color, logo_version });
});

// הכתובת באתר כוללת את logo_version, ולכן הדפדפן יכול לשמור את התמונה
storeRouter.get("/api/logo", async (req, res, next) => {
  try {
    const [[store]] = await db.promise().query("SELECT logo, logo_type FROM stores WHERE store_id = ?", [req.store.store_id]);
    if (!store.logo) return res.status(404).json({ message: "אין לוגו לחנות" });
    return res.set({ "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" })
      .type(store.logo_type).send(store.logo);
  } catch (error) {
    return next(error);
  }
});

// האתר בודק כאן אם הקוד שבדפדפן נכון. מי שהגיע לכאן כבר עבר את הבדיקה
storeRouter.get("/api/access", (req, res) => res.json({ ok: true }));

// הגבלת ניסיונות כניסה, הרשמה ואיפוס סיסמה
storeRouter.use(["/login", "/api/admin/enter", "/api/admin/verify-link"], createAuthLimiter());
storeRouter.use("/register", createAuthLimiter());
storeRouter.use(["/api/forgot-password", "/api/reset-password"], createAuthLimiter());

storeRouter.use("/api", require("./routes/checkout"));
storeRouter.use("/api/admin", require("./routes/management"));
storeRouter.use("/api/forgot-password", require("./routes/forgot_password"));
storeRouter.use("/api/reset-password", require("./routes/resetPassword"));

// בקבצים האלה הנתיב המלא כתוב בכל מסלול
storeRouter.use(require("./routes/auth"));
storeRouter.use(require("./routes/catalog"));
storeRouter.use(require("./routes/cart"));
storeRouter.use(require("./routes/invoices"));

// בקשה משובשת (למשל JSON לא תקין) מחזירה שגיאה מסודרת בלי פרטים פנימיים
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error("Unhandled error:", error);
  return res.status(status).json({ message: status === 500 ? "שגיאת שרת" : "הבקשה אינה תקינה" });
});

// הפעלת השרת
if (!process.env.SECRET_KEY) {
  console.error("SECRET_KEY is missing. Set it in process.env before starting the server.");
  process.exit(1);
}

// בבדיקות האוטומטיות טוענים את app בלי לפתוח את הפורט
if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    db.promise()
      .query("SELECT 1")
      .then(() => console.log("Connected to database"))
      .catch((error) => console.error("Database connection failed:", error.code || error.message));
  });
}

module.exports = app;
