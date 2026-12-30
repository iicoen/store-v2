const express = require("express");
const router = express.Router();

const db = require('../config/database');
const { sanitizeEmailInput } = require('../utils/normalizeEmail');
const { authenticateToken } = require('../middlewares/auth');
const { findManager } = require('../utils/managers');
const { MAX_IMPORT_ROWS, MAX_PRICE, MODES, buildImportPlan, saveImportPlan, parseNumber, isCount } = require('../utils/productImport');
const { readDesign } = require('../utils/storeDesign');
const { sendAdminLink, consumeAdminLink } = require('../utils/adminLinks');

const jwt = require("jsonwebtoken");

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../process.env') });

const SECRET_KEY = process.env.SECRET_KEY;

function createAdminToken(admin) {
  const { store_id, customer_id } = admin;
  return jwt.sign({ role: "admin", store_id, customer_id }, SECRET_KEY, { expiresIn: "1h" });
}

// דפדפן שאושר בקישור מהמייל מקבל אישור ל-30 יום. האישור לבדו לא נותן גישה, צריך גם להיכנס לחנות
function isTrustedDevice(deviceToken, admin) {
  try {
    const device = jwt.verify(deviceToken, SECRET_KEY);
    return device.purpose === "admin-device" && device.email === admin.email &&
      device.store_id === admin.store_id && device.customer_id === admin.customer_id;
  } catch {
    return false;
  }
}

// מעבר למצב מנהל, אחרי כניסה רגילה לחנות. מותר למנהל של החנות ולמנהל הראשי (ADMIN_EMAIL).
// בפעם הראשונה תמיד נשלח קישור למייל, כדי לוודא שהמייל באמת של המנהל.
// אחר כך קישור נשלח רק בדפדפן חדש, ורק אם האימות הדו-שלבי פעיל
router.post("/enter", authenticateToken, async (req, res) => {
  try {
    const manager = await findManager(req.store.store_id, req.user.userId);
    if (!manager) return res.status(403).json({ message: "אין לך הרשאת מנהל בחנות הזו" });

    const admin = { store_id: req.store.store_id, customer_id: manager.customer_id, email: manager.email };
    if (manager.isVerified && (!manager.twoStepLogin || isTrustedDevice(req.body.deviceToken, admin))) {
      return res.json({ token: createAdminToken(admin) });
    }

    try {
      await sendAdminLink(admin, req.store);
    } catch (error) {
      console.error("Admin link email failed:", error.code || error.message);
      return res.status(503).json({ message: "לא ניתן לשלוח את קישור הכניסה למייל. בדוק את הגדרות המייל בשרת." });
    }
    return res.status(202).json({ message: "נשלח אליך קישור למייל. פתח אותו בדפדפן הזה." });
  } catch (error) {
    console.error("Admin enter failed:", error);
    return res.status(500).json({ message: "שגיאת שרת" });
  }
});

router.post("/verify-link", async (req, res) => {
  const invalid = () =>
    res.status(400).json({ message: "הקישור לא תקין או שפג תוקפו. עבור שוב למצב מנהל כדי לקבל קישור חדש." });
  try {
    const admin = consumeAdminLink(req.body?.code);
    if (!admin || admin.store_id !== req.store.store_id) return invalid();

    // ייתכן שההרשאה בוטלה או שהמייל הוחלף אחרי שהקישור נשלח
    const manager = await findManager(admin.store_id, admin.customer_id);
    if (!manager || manager.email !== admin.email) return invalid();

    await db.promise().query(
      "UPDATE customers SET email_verified_at = COALESCE(email_verified_at, NOW()) WHERE customer_id = ? AND store_id = ?",
      [admin.customer_id, admin.store_id]
    );
    return res.json({
      token: createAdminToken(admin),
      deviceToken: jwt.sign({ purpose: "admin-device", ...admin }, SECRET_KEY, { expiresIn: "30d" }),
    });
  } catch (error) {
    console.error("Admin link failed:", error);
    return res.status(500).json({ message: "שגיאת שרת" });
  }
});

const authenticateAdmin = async (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) {
    return res.status(403).json({ error: "Token is missing" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, SECRET_KEY);
  } catch (err) {
    return res.status(403).json({ error: "Invalid or expired token" });
  }

  try {
    // מנהל של חנות אחת לא נכנס לניהול של חנות אחרת
    const isThisStore = decoded.role === "admin" && decoded.store_id === req.store.store_id;
    const manager = isThisStore ? await findManager(decoded.store_id, decoded.customer_id) : null;
    if (!manager?.isVerified) return res.status(403).json({ error: "Access denied" });
    req.manager = manager;
    return next();
  } catch (error) {
    return next(error);
  }
};

// פעולות של המנהל הראשי בלבד
const requireMainAdmin = (req, res, next) =>
  req.manager.isMainAdmin ? next() : res.status(403).json({ message: "רק המנהל הראשי יכול לבצע את הפעולה הזו" });

// יציאת מנהל. הטוקן נמחק בדפדפן, והשרת לא שומר רשימת טוקנים
router.post("/logout", (req, res) => {
  res.json({ message: "Logged out successfully" });
});

// שגיאות מסד נרשמות בשרת. למנהל חוזרת הודעה ברורה בלי פרטים פנימיים
function sendDbError(res, error, message, inUseMessage) {
  if (error.code === "ER_ROW_IS_REFERENCED_2" && inUseMessage) {
    return res.status(409).json({ message: inUseMessage });
  }
  // המסד לא מאפשר לקשר מוצר לקטגוריה שלא קיימת בחנות הזו
  if (error.code === "ER_NO_REFERENCED_ROW_2") {
    return res.status(400).json({ message: "הקטגוריה לא נמצאה" });
  }
  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ message: "המייל או תעודת הזהות כבר רשומים" });
  }
  console.error(message, error);
  return res.status(500).json({ message });
}

// קבלת רשימת לקוחות
router.get('/customers', authenticateAdmin , async (req, res) => {
  try {    
    const [rows] = await db.promise().query('SELECT * FROM customers WHERE store_id = ?', [req.store.store_id]);
    res.json(rows);
  } catch (error) {
    sendDbError(res, error, "שגיאה בטעינת הלקוחות");
  }
});

// מנקה את פרטי הלקוח. שדה ריק נשמר כ-NULL, כי מייל ותעודת זהות חייבים להיות ייחודיים
function parseCustomer(body) {
  const clean = (value) => String(value ?? "").trim() || null;
  const firstName = clean(body.first_name);
  const lastName = clean(body.last_name);
  if (!firstName || !lastName) return { error: "חסר שם פרטי או שם משפחה" };

  let email = null;
  if (clean(body.email)) {
    const sanitized = sanitizeEmailInput(body.email);
    if (!sanitized.valid) return { error: "כתובת המייל אינה תקינה" };
    email = sanitized.email;
  }
  return {
    values: [firstName, lastName, clean(body.identity_number), clean(body.address), clean(body.phone), email, clean(body.shipping_address)],
  };
}

// הוספת לקוח חדש
router.post('/customers', authenticateAdmin , async (req, res) => {
  const { error: inputError, values } = parseCustomer(req.body);
  if (inputError) return res.status(400).json({ message: inputError });
  try {
    await db.promise().query(
      `INSERT INTO customers (store_id, first_name, last_name, identity_number, address, phone, email, shipping_address) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.store.store_id, ...values]
    );
    res.status(201).json({ message: 'Customer added successfully' });
  } catch (error) {
    sendDbError(res, error, "שגיאה בהוספת הלקוח");
  }
});

// עדכון פרטי לקוח. מייל שהוחלף צריך אימות מחדש לפני כניסה למצב מנהל
router.put('/customers/:id', authenticateAdmin, async (req, res) => {
  const customerId = req.params.id;
  const { error: inputError, values } = parseCustomer(req.body);
  if (inputError) return res.status(400).json({ message: inputError });
  try {
    const result = await db.withTransaction(async (connection) => {
      const [updated] = await connection.query(
        `UPDATE customers 
        SET email_verified_at = IF(email <=> ?, email_verified_at, NULL),
            first_name = ?, last_name = ?, identity_number = ?, address = ?, phone = ?, email = ?, shipping_address = ?
        WHERE customer_id = ? AND store_id = ?`,
        [values[5], ...values, customerId, req.store.store_id]
      );
      // תעודת הזהות שמורה גם בטבלת הכניסה, ושתיהן חייבות להתעדכן יחד
      await connection.query(
        "UPDATE users SET identity_number = ? WHERE customer_id = ? AND store_id = ?",
        [values[2], customerId, req.store.store_id]
      );
      return updated;
    });
    if (result.affectedRows === 0) return res.status(404).json({ message: "הלקוח לא נמצא" });
    res.json({ message: 'Customer updated successfully' });
  } catch (error) {
    sendDbError(res, error, "שגיאה בעדכון הלקוח");
  }
});

// מינוי לקוח למנהל החנות, או ביטול המינוי
router.put('/customers/:id/manager', authenticateAdmin, requireMainAdmin, async (req, res) => {
  const isManager = req.body.is_manager;
  if (typeof isManager !== "boolean") return res.status(400).json({ message: "הבקשה אינה תקינה" });
  try {
    const [[customer]] = await db.promise().query(
      "SELECT email FROM customers WHERE customer_id = ? AND store_id = ?",
      [req.params.id, req.store.store_id]
    );
    if (!customer) return res.status(404).json({ message: "הלקוח לא נמצא" });
    if (isManager && !customer.email) return res.status(400).json({ message: "למנהל חייב להיות מייל" });
    await db.promise().query(
      "UPDATE customers SET is_manager = ? WHERE customer_id = ? AND store_id = ?",
      [isManager, req.params.id, req.store.store_id]
    );
    res.json({ message: isManager ? "הלקוח מונה למנהל" : "המינוי בוטל" });
  } catch (error) {
    sendDbError(res, error, "שגיאה בעדכון ההרשאה");
  }
});

// מחיקת לקוח
router.delete('/customers/:id', authenticateAdmin, async (req, res) => {
  const customerId = req.params.id;
  
  try {
    const [result] = await db.withTransaction(async (connection) => {
      await connection.query('DELETE FROM cartitems WHERE customer_id = ? AND store_id = ?', [customerId, req.store.store_id]);
      return connection.query('DELETE FROM customers WHERE customer_id = ? AND store_id = ?', [customerId, req.store.store_id]);
    });
    if (result.affectedRows === 0) return res.status(404).json({ message: "הלקוח לא נמצא" });
    res.json({ message: 'Customer deleted successfully' });
  } catch (error) {
    sendDbError(res, error, "שגיאה במחיקת הלקוח", "אי אפשר למחוק לקוח שיש לו הזמנות.");
  }
});

//מוצרים

// בודק את פרטי המוצר ומחזיר ערכים מוכנים לשמירה, או הודעת שגיאה
function parseProduct(body) {
  const name = String(body.product_name ?? body.name ?? "").trim();
  const price = Number(body.price);
  const quantity = Number(body.quantity_in_stock ?? body.quantity ?? 0);
  const recommended = Number(body.recommended_quantity ?? 10);
  const imageUrl = String(body.image_url ?? "").trim();

  if (!name) return { error: "חסר שם מוצר" };
  if (body.price === "" || body.price == null || !Number.isFinite(price) || price < 0) return { error: "המחיר אינו תקין" };
  if (!Number.isInteger(quantity) || quantity < 0) return { error: "הכמות במלאי אינה תקינה" };
  if (!Number.isInteger(recommended) || recommended < 0) return { error: "הכמות המומלצת אינה תקינה" };
  if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return { error: "קישור לתמונה חייב להתחיל ב-http או https" };
  if (imageUrl.length > 255) return { error: "הקישור לתמונה ארוך מדי" };

  return {
    values: [name, price, body.description || null, quantity, recommended, imageUrl || null, body.category_id || null],
  };
}

router.post("/products", authenticateAdmin, async (req, res) => {
  const { error, values } = parseProduct(req.body);
  if (error) return res.status(400).json({ message: error });

  try {
    await db.promise().query(
      `INSERT INTO products (store_id, product_name, price, description, quantity_in_stock, recommended_quantity, image_url, category_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.store.store_id, ...values]
    );
    res.status(201).json({ message: "Product added" });
  } catch (err) {
    sendDbError(res, err, "שגיאה בהוספת המוצר");
  }
});

// מעדכן מוצר בלי לדרוס מכירות: expectedQuantity הוא המלאי שהמנהל ראה על המסך.
// אם המלאי במסד כבר שונה והמנהל ניסה לשנות אותו, שום דבר לא נשמר
async function updateProduct(req, res, changes, expectedQuantity) {
  try {
    const result = await db.withTransaction(async (connection) => {
      const [[product]] = await connection.query(
        "SELECT quantity_in_stock FROM products WHERE product_id = ? AND store_id = ? FOR UPDATE",
        [req.params.id, req.store.store_id]
      );
      if (!product) return { status: 404, message: "המוצר לא נמצא" };

      const values = { ...changes };
      if (expectedQuantity !== undefined && values.quantity_in_stock !== undefined) {
        if (values.quantity_in_stock === expectedQuantity) {
          delete values.quantity_in_stock; // המנהל לא נגע במלאי, ולכן נשאר המלאי שבמסד
        } else if (product.quantity_in_stock !== expectedQuantity) {
          return { status: 409, message: `המלאי השתנה בינתיים ל-${product.quantity_in_stock}. בדוק ונסה שוב.` };
        }
      }
      // שמות העמודות נקבעים בקוד ולא בבקשה
      const columns = Object.keys(values);
      if (columns.length > 0) {
        await connection.query(
          `UPDATE products SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE product_id = ? AND store_id = ?`,
          [...Object.values(values), req.params.id, req.store.store_id]
        );
      }
      return { status: 200, message: "Product updated successfully" };
    });
    return res.status(result.status).json({ message: result.message });
  } catch (err) {
    return sendDbError(res, err, "שגיאה בעדכון המוצר");
  }
}

router.put('/products/:id', authenticateAdmin, (req, res) => {
  const { error, values } = parseProduct(req.body);
  if (error) return res.status(400).json({ message: error });
  const [product_name, price, description, quantity_in_stock, recommended_quantity, image_url, category_id] = values;
  const changes = { product_name, price, description, quantity_in_stock, recommended_quantity, image_url, category_id };
  return updateProduct(req, res, changes, req.body.expected_quantity);
});

// עריכה מהירה מהטבלה: מחיר או מלאי בלבד
router.patch('/products/:id', authenticateAdmin, (req, res) => {
  const { price, quantity_in_stock, expected_quantity } = req.body;
  const changes = {};
  if (price !== undefined) {
    const value = parseNumber(price);
    if (value === null || !(value >= 0 && value <= MAX_PRICE)) return res.status(400).json({ message: "המחיר אינו תקין" });
    changes.price = Math.round(value * 100) / 100;
  }
  if (quantity_in_stock !== undefined) {
    const value = parseNumber(quantity_in_stock);
    if (value === null || !isCount(value)) return res.status(400).json({ message: "הכמות במלאי אינה תקינה" });
    if (!isCount(expected_quantity)) return res.status(400).json({ message: "הבקשה אינה תקינה" });
    changes.quantity_in_stock = value;
  }
  if (Object.keys(changes).length === 0) return res.status(400).json({ message: "הבקשה אינה תקינה" });
  return updateProduct(req, res, changes, expected_quantity);
});

// מוצר שנמכר נשאר, כי חשבוניות קיימות מצביעות עליו
router.delete("/products/:id", authenticateAdmin, async (req, res) => {
  const productId = req.params.id;
  try {
    const [result] = await db.withTransaction(async (connection) => {
      await connection.query("DELETE FROM cartitems WHERE product_id = ? AND store_id = ?", [productId, req.store.store_id]);
      return connection.query("DELETE FROM products WHERE product_id = ? AND store_id = ?", [productId, req.store.store_id]);
    });
    if (result.affectedRows === 0) return res.status(404).json({ message: "המוצר לא נמצא" });
    res.json({ message: "Product deleted" });
  } catch (err) {
    sendDbError(res, err, "שגיאה במחיקת המוצר", "אי אפשר למחוק מוצר שכבר נמכר. אפשר לעדכן את המלאי שלו ל-0.");
  }
});

// עדכון מוצרים מקובץ. בלי planId מחזיר תצוגה מקדימה, ועם planId שומר בדיוק את מה שהוצג
router.post("/products/import", authenticateAdmin, async (req, res) => {
  const { rows, mode = "set", planId } = req.body;
  if (!Array.isArray(rows) || rows.length === 0 || !MODES.includes(mode)) {
    return res.status(400).json({ message: "הבקשה אינה תקינה" });
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    return res.status(400).json({ message: `אפשר לעדכן עד ${MAX_IMPORT_ROWS} שורות בקובץ אחד` });
  }

  const storeId = req.store.store_id;
  const loadPlan = async (connection, lock = "") => {
    const [products] = await connection.query(
      `SELECT product_id, product_name, category_id, price, quantity_in_stock, recommended_quantity
       FROM products WHERE store_id = ? ORDER BY product_id ${lock}`,
      [storeId]
    );
    const [categories] = await connection.query("SELECT category_id, category_name FROM categories WHERE store_id = ?", [storeId]);
    return { plan: buildImportPlan({ rows, products, categories, mode }), categories };
  };

  try {
    if (!planId) return res.json((await loadPlan(db.promise())).plan);

    const { plan, isSaved } = await db.withTransaction(async (connection) => {
      // FOR UPDATE: הזמנה שמתבצעת עכשיו מחכה, ולא משנה מלאי באמצע העדכון
      const current = await loadPlan(connection, "FOR UPDATE");
      if (current.plan.planId !== planId) return { plan: current.plan, isSaved: false };
      await saveImportPlan(connection, storeId, current.plan, current.categories);
      return { plan: current.plan, isSaved: true };
    });
    if (!isSaved) {
      return res.status(409).json({ message: "המלאי השתנה מאז התצוגה. בדוק את התצוגה המעודכנת ואשר שוב.", plan });
    }
    return res.json({ message: `נשמר: ${plan.counts.update} מוצרים עודכנו, ${plan.counts.new} נוספו.`, counts: plan.counts });
  } catch (error) {
    if (error.code === "ER_LOCK_DEADLOCK") {
      return res.status(409).json({ message: "בוצעה הזמנה באותו רגע, ושום דבר לא נשמר. נסה שוב." });
    }
    return sendDbError(res, error, "שגיאה בעדכון המלאי מהקובץ. שום דבר לא נשמר.");
  }
});

// הוספת קטגוריה חדשה
const MAX_CATEGORY_NAME = 50; // כמו העמודה במסד

function parseCategoryName(body) {
  const name = String(body.category_name ?? "").trim();
  if (!name) return { error: "חסר שם קטגוריה" };
  if (name.length > MAX_CATEGORY_NAME) return { error: `שם הקטגוריה ארוך מ-${MAX_CATEGORY_NAME} תווים` };
  return { name };
}

function sendCategoryError(res, err, message) {
  if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "הקטגוריה כבר קיימת" });
  return sendDbError(res, err, message);
}

router.post('/categories', authenticateAdmin, async (req, res) => {
  const { error, name } = parseCategoryName(req.body);
  if (error) return res.status(400).json({ message: error });
  try {
    await db.promise().query('INSERT INTO categories (store_id, category_name) VALUES (?, ?)', [req.store.store_id, name]);
    return res.status(201).json({ message: 'קטגוריה נוספה בהצלחה' });
  } catch (err) {
    return sendCategoryError(res, err, "שגיאה בהוספת קטגוריה");
  }
});

router.put('/categories/:id', authenticateAdmin, async (req, res) => {
  const { error, name } = parseCategoryName(req.body);
  if (error) return res.status(400).json({ message: error });
  try {
    const [result] = await db.promise().query(
      "UPDATE categories SET category_name = ? WHERE category_id = ? AND store_id = ?",
      [name, req.params.id, req.store.store_id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: "הקטגוריה לא נמצאה" });
    return res.json({ message: "השם עודכן" });
  } catch (err) {
    return sendCategoryError(res, err, "שגיאה בעדכון הקטגוריה");
  }
});

// המוצרים לא נמחקים, רק נשארים בלי קטגוריה. expected_products הוא המספר שהמנהל ראה ואישר
router.delete('/categories/:id', authenticateAdmin, async (req, res) => {
  const expected = req.body.expected_products;
  if (!isCount(expected)) return res.status(400).json({ message: "הבקשה אינה תקינה" });
  const ids = [req.store.store_id, req.params.id];
  try {
    const result = await db.withTransaction(async (connection) => {
      const [[category]] = await connection.query(
        "SELECT category_id FROM categories WHERE store_id = ? AND category_id = ? FOR UPDATE", ids
      );
      if (!category) return { status: 404, message: "הקטגוריה לא נמצאה" };
      const [products] = await connection.query(
        "SELECT product_id FROM products WHERE store_id = ? AND category_id = ? FOR UPDATE", ids
      );
      if (products.length !== expected) {
        return { status: 409, message: `מספר המוצרים בקטגוריה השתנה ל-${products.length}. בדוק ונסה שוב.` };
      }
      await connection.query("UPDATE products SET category_id = NULL WHERE store_id = ? AND category_id = ?", ids);
      await connection.query("DELETE FROM categories WHERE store_id = ? AND category_id = ?", ids);
      return { status: 200, message: "הקטגוריה נמחקה" };
    });
    return res.status(result.status).json({ message: result.message });
  } catch (err) {
    return sendDbError(res, err, "שגיאה במחיקת הקטגוריה");
  }
});

// הזמנות

const ORDER_STATUSES = ["Pending", "Paid", "Canceled"];

router.get('/orders', authenticateAdmin, async (req, res) => {
  try {
    const [orders] = await db.promise().query(
      `SELECT i.invoice_id, i.created_at, i.total_amount, i.payment_status,
              c.first_name, c.last_name, c.email, c.phone, c.shipping_address, c.address
       FROM invoices i
       LEFT JOIN customers c ON c.customer_id = i.customer_id
       WHERE i.store_id = ?
       ORDER BY i.invoice_id DESC`,
      [req.store.store_id]
    );
    res.json(orders);
  } catch (error) {
    sendDbError(res, error, "שגיאה בטעינת ההזמנות");
  }
});

router.get('/orders/:id/items', authenticateAdmin, async (req, res) => {
  try {
    const [items] = await db.promise().query(
      `SELECT ii.item_id, p.product_name, ii.quantity, ii.unit_price
       FROM invoiceitems ii
       JOIN products p ON p.product_id = ii.product_id
       WHERE ii.invoice_id = ? AND ii.store_id = ?`,
      [req.params.id, req.store.store_id]
    );
    res.json(items);
  } catch (error) {
    sendDbError(res, error, "שגיאה בטעינת פריטי ההזמנה");
  }
});

// שינוי סטטוס. ביטול מחזיר את הפריטים למלאי, ולכן הוא סופי
router.put('/orders/:id/status', authenticateAdmin, async (req, res) => {
  const { status } = req.body;
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ message: "סטטוס לא תקין" });
  }

  try {
    const result = await db.withTransaction(async (connection) => {
      const [rows] = await connection.query(
        "SELECT payment_status FROM invoices WHERE invoice_id = ? AND store_id = ? FOR UPDATE",
        [req.params.id, req.store.store_id]
      );
      if (rows.length === 0) return { status: 404, message: "ההזמנה לא נמצאה" };
      const current = rows[0].payment_status;
      if (current === status) return { status: 200, message: "הסטטוס לא השתנה" };
      if (current === "Canceled") return { status: 409, message: "אי אפשר לשנות הזמנה שבוטלה" };

      if (status === "Canceled") {
        await connection.query(
          `UPDATE products p
           JOIN (SELECT product_id, SUM(quantity) AS quantity FROM invoiceitems WHERE invoice_id = ? GROUP BY product_id) sold
             ON sold.product_id = p.product_id
           SET p.quantity_in_stock = p.quantity_in_stock + sold.quantity`,
          [req.params.id]
        );
      }
      await connection.query("UPDATE invoices SET payment_status = ? WHERE invoice_id = ?", [status, req.params.id]);
      return { status: 200, message: "הסטטוס עודכן" };
    });
    res.status(result.status).json({ message: result.message });
  } catch (error) {
    sendDbError(res, error, "שגיאה בעדכון ההזמנה");
  }
});

// דוחות. הזמנות שבוטלו לא נספרות במכירות
router.get('/reports', authenticateAdmin, async (req, res) => {
  try {
    const [[summary], [topProducts], [lowStock]] = await Promise.all([
      db.promise().query(
        `SELECT COUNT(CASE WHEN payment_status <> 'Canceled' THEN 1 END) AS orders_count,
                COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN total_amount END), 0) AS paid_total,
                COALESCE(SUM(CASE WHEN payment_status = 'Pending' THEN total_amount END), 0) AS pending_total,
                COUNT(CASE WHEN payment_status = 'Canceled' THEN 1 END) AS canceled_count
         FROM invoices
         WHERE store_id = ?`,
        [req.store.store_id]
      ),
      db.promise().query(
        `SELECT p.product_id, p.product_name, SUM(ii.quantity) AS units_sold, SUM(ii.quantity * ii.unit_price) AS sales_total
         FROM invoiceitems ii
         JOIN invoices i ON i.invoice_id = ii.invoice_id
         JOIN products p ON p.product_id = ii.product_id
         WHERE i.store_id = ? AND i.payment_status <> 'Canceled'
         GROUP BY p.product_id, p.product_name
         ORDER BY units_sold DESC, p.product_id
         LIMIT 5`,
        [req.store.store_id]
      ),
      db.promise().query(
        `SELECT product_id, product_name, quantity_in_stock, recommended_quantity
         FROM products
         WHERE store_id = ? AND quantity_in_stock < recommended_quantity
         ORDER BY quantity_in_stock, product_id`,
        [req.store.store_id]
      ),
    ]);
    res.json({ summary: summary[0], topProducts, lowStock });
  } catch (error) {
    sendDbError(res, error, "שגיאה בטעינת הדוחות");
  }
});

// בדיקת הטוקן, ופרטי המנהל להצגה במסך
router.get('/verify', authenticateAdmin, (req, res) => {
  // הקוד נשמר בדפדפן של המנהל, כדי שחנות סגורה תיפתח לו
  res.status(200).json({ message: 'Token is valid', admin: req.manager, accessCode: req.store.access_code || "" });
});

const storeSettings = ({ demo_notice, is_locked, access_code }) => ({
  demoNotice: Boolean(demo_notice),
  isLocked: Boolean(is_locked),
  accessCode: access_code || "",
});

router.get('/settings', authenticateAdmin, (req, res) => res.json(storeSettings(req.store)));

// שורת ההדגמה, סגירת החנות וקוד הכניסה. מעדכנים רק מה שנשלח
router.put('/settings', authenticateAdmin, async (req, res) => {
  const { demoNotice, isLocked, accessCode } = { ...storeSettings(req.store), ...req.body };
  if (typeof demoNotice !== "boolean" || typeof isLocked !== "boolean" || typeof accessCode !== "string") {
    return res.status(400).json({ message: "ערך ההגדרה אינו תקין" });
  }
  // הקוד נשלח בכותרת של הבקשה, ולכן מותרים בו רק תווים באנגלית
  if (!/^[A-Za-z0-9-]{6,50}$/.test(accessCode) && (isLocked || accessCode !== "")) {
    return res.status(400).json({ message: "קוד הכניסה: לפחות 6 תווים, אותיות באנגלית, ספרות או מקף" });
  }
  try {
    await db.promise().query(
      "UPDATE stores SET demo_notice = ?, is_locked = ?, access_code = ? WHERE store_id = ?",
      [demoNotice, isLocked, accessCode || null, req.store.store_id]
    );
    res.json({ demoNotice, isLocked, accessCode });
  } catch (error) {
    sendDbError(res, error, "שגיאה בשמירת ההגדרות");
  }
});

// עיצוב, צבע ולוגו נשמרים יחד, כמו שהמנהל ראה בתצוגה המקדימה
router.put('/design', authenticateAdmin, async (req, res) => {
  const { values, error } = readDesign(req.body);
  if (error) return res.status(400).json({ message: error });
  try {
    await db.promise().query("UPDATE stores SET ? WHERE store_id = ?", [values, req.store.store_id]);
    const { theme, accent_color, logo_version = req.store.logo_version } = values;
    res.json({ theme, accent_color, logo_version });
  } catch (dbError) {
    sendDbError(res, dbError, "שגיאה בשמירת העיצוב");
  }
});

// כל מנהל בוחר לעצמו אם לבקש קישור במייל בדפדפן חדש
router.put('/two-step', authenticateAdmin, async (req, res) => {
  const { enabled } = req.body;
  if (typeof enabled !== "boolean") return res.status(400).json({ message: "הבקשה אינה תקינה" });
  try {
    await db.promise().query(
      "UPDATE customers SET two_step_login = ? WHERE customer_id = ? AND store_id = ?",
      [enabled, req.manager.customer_id, req.store.store_id]
    );
    res.json({ message: enabled ? "האימות הדו-שלבי הופעל" : "האימות הדו-שלבי כובה" });
  } catch (error) {
    sendDbError(res, error, "שגיאה בשמירת ההגדרה");
  }
});

module.exports = router;
