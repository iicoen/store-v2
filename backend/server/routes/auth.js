// הרשמה, כניסה ובדיקת הטוקן של הלקוח
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const db = require("../config/database");
const { authenticateToken } = require("../middlewares/auth");
const { isValidIsraeliId } = require("../middlewares/isValidIsraeliId");
const { authDebug, maskEmail, maskIdentity } = require("../utils/authDebug");
const { findManager } = require("../utils/managers");
const { normalizeEmail, sanitizeEmailInput } = require("../utils/normalizeEmail");
const { MIN_PASSWORD_LENGTH, isNonEmptyString, isValidNewPassword } = require("../utils/validation");

const router = express.Router();
const SECRET_KEY = process.env.SECRET_KEY;

router.post("/register", async (req, res) => {
  const {
    first_name,
    last_name,
    identity_number,
    address,
    phone,
    email,
    shipping_address,
    password,
  } = req.body;
  const sanitizedEmail = sanitizeEmailInput(email);
  const normalizedEmail = sanitizedEmail.email;
  const normalizedIdentity = String(identity_number ?? "").trim();

  if (!isNonEmptyString(first_name) || !isNonEmptyString(last_name) || !normalizedIdentity) {
    return res.status(400).json({ message: "לא מילאת את כל שדות החובה" });
  }
  if (!sanitizedEmail.valid) {
    return res.status(400).json({ message: "כתובת המייל אינה תקינה" });
  }
  if (!/^\d{9}$/.test(normalizedIdentity) || !isValidIsraeliId(normalizedIdentity)) {
    return res.status(400).json({ message: "תעודת הזהות אינה תקינה. יש להזין 9 ספרות" });
  }
  if (!isValidNewPassword(password)) {
    return res.status(400).json({ message: `הסיסמה חייבת להכיל לפחות ${MIN_PASSWORD_LENGTH} תווים` });
  }

  try {
    const [existing] = await db.promise().query(
      "SELECT identity_number, email FROM customers WHERE store_id = ? AND (identity_number = ? OR LOWER(email) = ?)",
      [req.store.store_id, normalizedIdentity, normalizedEmail]
    );
    authDebug("register:customer-lookup", { identity: maskIdentity(normalizedIdentity), email: maskEmail(normalizedEmail), rows: existing.length });

    if (existing.some((row) => String(row.identity_number) === normalizedIdentity)) {
      return res.status(409).json({ message: "תעודת הזהות כבר רשומה" });
    }
    if (existing.length > 0) {
      return res.status(409).json({ message: "המייל כבר רשום" });
    }

    // הצפנת הסיסמה
    const saltRounds = 10; // מספר הסבבים בהצפנה
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // הוספת המשתמש לטבלת הלקוחות
    // שתי ההוספות בטרנזקציה, כדי שלא יישאר לקוח בלי משתמש
    await db.withTransaction(async (connection) => {
      const [customerResult] = await connection.query(
        `INSERT INTO customers (store_id, first_name, last_name, identity_number, address, phone, email, shipping_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.store.store_id, first_name, last_name, normalizedIdentity, address, phone, normalizedEmail, shipping_address]
      );

      // הוספת המשתמש לטבלת המשתמשים עם הסיסמה המוצפנת
      const [userResult] = await connection.query(
        `INSERT INTO users (store_id, customer_id, identity_number, password_hash) VALUES (?, ?, ?, ?)`,
        [req.store.store_id, customerResult.insertId, normalizedIdentity, passwordHash]
      );
      authDebug("register:user-insert", { customer_id: customerResult.insertId, user_id: userResult.insertId });
    });

    return res.status(201).json({ message: "User registered successfully" });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "המייל או תעודת הזהות כבר רשומים" });
    }
    console.error("Register failed:", error);
    return res.status(500).json({ message: "שגיאת שרת" });
  }
});

router.post("/login", async (req, res) => {
  const rawIdentifier = String(req.body.identifier ?? req.body.identity_number ?? "");
  const identifier = rawIdentifier.normalize("NFKC").replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0000-\u001F\u007F-\u009F\u00A0]/g, "").trim();
  const { password } = req.body;

  // בלי הבדיקה הזו bcrypt.compare מקבל undefined וזורק שגיאה שמפילה את השרת
  if (!identifier || !isNonEmptyString(password)) {
    return res.status(400).json({ message: "יש להזין מייל או תעודת זהות וסיסמה" });
  }

  const isEmail = identifier.includes("@");
  const normalizedIdentifier = isEmail ? normalizeEmail(identifier) : identifier;

  try {
    const userQuery = `
      SELECT users.user_id, users.customer_id, users.identity_number, users.password_hash,
             customers.email, customers.first_name, customers.last_name
      FROM customers
      JOIN users ON users.customer_id = customers.customer_id
      WHERE customers.store_id = ? AND ${isEmail ? "LOWER(customers.email) = ?" : "customers.identity_number = ?"}
      LIMIT 1`;
    authDebug("login:request", {
      identifier_type: isEmail ? "email" : "identity",
      identifier: isEmail ? maskEmail(normalizedIdentifier) : maskIdentity(normalizedIdentifier),
      identifier_length: normalizedIdentifier.length,
      has_password: Boolean(password),
    });
    const [results] = await db.promise().query(userQuery, [req.store.store_id, normalizedIdentifier]);
    authDebug("login:user-lookup", { rows: results.length });
    if (results.length === 0) {
      return res.status(400).json({ message: "מייל, תעודת זהות או סיסמה שגויים" });
    }

    const user = results[0];
    authDebug("login:user-found", { user_id: user.user_id, customer_id: user.customer_id, hash_length: user.password_hash?.length, hash_prefix: user.password_hash?.slice(0, 4) });
    const isPasswordMatch = await bcrypt.compare(password, user.password_hash);
    authDebug("login:bcrypt", { match: isPasswordMatch });
    if (!isPasswordMatch) {
      return res.status(400).json({ message: "מייל, תעודת זהות או סיסמה שגויים" });
    }

    const customerData = {
      userId: user.customer_id,
      storeId: req.store.store_id,
      identity: user.identity_number,
      email: user.email,
      full_name: `${user.first_name} ${user.last_name}`,
    };
    const token = jwt.sign(customerData, SECRET_KEY, { expiresIn: "1h" });
    res.status(200).json({ message: "התחברות הצליחה", token });
  } catch (error) {
    console.error("Login failed:", error);
    res.status(500).json({ message: "שגיאת שרת" });
  }
});

router.post("/verify-token", authenticateToken, async (req, res) => {
  try {
    // שים לב שהתהליך הזה מיותר אחרי ששידרגתי את הטוקן אפשר לשלוף את זה בצד שרת מהטוקן
    const fullNameQuery = `SELECT CONCAT(first_name, ' ', last_name) AS full_name FROM customers WHERE customer_id = ?;`;
    const [results] = await db
      .promise()
      .query(fullNameQuery, [req.user.userId]); // מחכים לתוצאה של השאילתא
    const fullName = results.length > 0 ? results[0].full_name : null; // מחלצים את השם המלא // מדפיסים את השם המלא //
    const canManage = Boolean(await findManager(req.store.store_id, req.user.userId));
    res.status(200).json({ valid: true, userName: fullName, canManage }); // מחזירים את השם המלא
  } catch (queryError) {
    console.error("Query Error:", queryError);
    res.status(500).json({ valid: false, error: "Database query failed" });
  }
});

module.exports = router;
