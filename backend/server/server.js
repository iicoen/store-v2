// נקודת הכניסה של השרת: הגדרות כלליות וחיבור קובצי המסלולים מתוך routes
const path = require("path");
// חייב להיות ראשון, כי שאר הקבצים קוראים את ההגדרות בזמן הטעינה
require("dotenv").config({ path: path.join(__dirname, "process.env") });

const express = require("express");
const cors = require("cors");
const db = require("./config/database");
const { createAuthLimiter } = require("./middlewares/rateLimit");

const app = express();
const port = process.env.PORT || 3001;

// בלי CORS_ORIGIN כל הדומיינים מורשים
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()) : true,
}));
app.use(express.json());

// בענן השרת יושב מאחורי proxy, וצריך להגדיר TRUST_PROXY=1 כדי לזהות את כתובת הלקוח
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

// הגבלת ניסיונות כניסה, הרשמה ואיפוס סיסמה
app.use(["/login", "/api/admin/login", "/api/admin/verify-link"], createAuthLimiter());
app.use("/register", createAuthLimiter());
app.use(["/api/forgot-password", "/api/reset-password"], createAuthLimiter());

app.use("/api", require("./routes/checkout"));
app.use("/api/admin", require("./routes/management"));
app.use("/api/forgot-password", require("./routes/forgot_password"));
app.use("/api/reset-password", require("./routes/resetPassword"));

// בקבצים האלה הנתיב המלא כתוב בכל מסלול
app.use(require("./routes/auth"));
app.use(require("./routes/catalog"));
app.use(require("./routes/cart"));
app.use(require("./routes/invoices"));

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
