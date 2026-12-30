// עדכון מוצרים מקובץ. הדפדפן קורא את הקובץ ושולח שורות, וכאן בודקים מה כל שורה תשנה.
// תא ריק = לא לשנות את הערך הקיים.
const crypto = require("crypto");

const MAX_IMPORT_ROWS = 2000;
const MAX_PRICE = 99999999.99; // הגבול של העמודה במסד
const MAX_COUNT = 2147483647;
const MODES = ["set", "add"]; // set = הכמות בקובץ היא המלאי החדש, add = סחורה שהגיעה ומתווספת למלאי

const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const cleanText = (value) =>
  typeof value === "string" || typeof value === "number"
    ? String(value).replace(INVISIBLE, "").replace(/\s+/g, " ").trim()
    : "";
const nameKey = (value) => cleanText(value).toLowerCase();

// מקבל 1234, "1,234.50" או "₪ 12.5". פסיק מותר רק כמפריד אלפים, כדי ש-"12,5" לא יהפוך ל-125.
// מחזיר null לתא ריק ו-NaN לערך לא תקין
function parseNumber(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  if (typeof value !== "string") return NaN;
  const text = value.replace(INVISIBLE, "").replace(/[₪\s]/g, "");
  if (text === "") return null;
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) return Number(text.replace(/,/g, ""));
  return NaN;
}

const isCount = (value) => Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;

function planRow(input, { byId, byName, categoryByName, categoryById, mode, seen }) {
  const row = input && typeof input === "object" ? input : {};
  const name = cleanText(row.product_name);
  const result = { row: Number.isInteger(row.row) ? row.row : null, product_id: null, product_name: name, changes: [] };
  const fail = (message) => ({ ...result, status: "error", changes: [], message });

  const id = parseNumber(row.product_id);
  let product = null;
  if (id !== null) {
    product = byId.get(id);
    if (!product) return fail("מספר המוצר לא קיים בחנות");
  } else {
    if (!name) return fail("חסר שם מוצר או מספר מוצר");
    const matches = byName.get(nameKey(name)) || [];
    if (matches.length > 1) return fail("יש כמה מוצרים בשם הזה. הוסף את מספר המוצר");
    product = matches[0] || null;
  }
  if (product) {
    result.product_id = product.product_id;
    result.product_name = product.product_name;
  }
  if (name.length > 100) return fail("שם המוצר ארוך מדי");

  // אותו מוצר פעמיים בקובץ: לא ברור איזו שורה נכונה
  const key = product ? `id:${product.product_id}` : `name:${nameKey(name)}`;
  if (seen.has(key)) return fail("המוצר כבר מופיע בשורה קודמת בקובץ");
  seen.add(key);

  let price = parseNumber(row.price);
  if (price !== null) {
    price = Math.round(price * 100) / 100;
    if (!(price >= 0 && price <= MAX_PRICE)) return fail("המחיר אינו תקין");
  }
  let quantity = parseNumber(row.quantity);
  if (quantity !== null && !isCount(quantity)) return fail("הכמות אינה תקינה");
  if (quantity !== null && mode === "add") quantity += product ? product.quantity_in_stock : 0;
  if (quantity !== null && !isCount(quantity)) return fail("הכמות אינה תקינה");
  const recommended = parseNumber(row.recommended_quantity);
  if (recommended !== null && !isCount(recommended)) return fail("הכמות המומלצת אינה תקינה");

  let category = null;
  if (cleanText(row.category)) {
    category = categoryByName.get(nameKey(row.category));
    if (!category) return fail(`הקטגוריה "${cleanText(row.category)}" לא קיימת בחנות`);
  }

  if (!product && price === null) return fail("לא נמצא מוצר בשם הזה. כדי להוסיף מוצר חדש צריך גם מחיר");

  const change = (field, from, to) => {
    if (to !== null && from !== to) result.changes.push({ field, from, to });
  };
  if (product) {
    change("product_name", product.product_name, name || null);
    change("category", categoryById.get(product.category_id)?.category_name ?? null, category?.category_name ?? null);
    change("price", Number(product.price), price);
    change("quantity_in_stock", product.quantity_in_stock, quantity);
    change("recommended_quantity", product.recommended_quantity, recommended);
    return { ...result, status: result.changes.length ? "update" : "same" };
  }
  change("category", null, category?.category_name ?? null);
  change("price", null, price);
  change("quantity_in_stock", null, quantity ?? 0);
  change("recommended_quantity", null, recommended ?? 10);
  return { ...result, status: "new" };
}

// מחזיר מה יקרה לכל שורה, בלי לשמור כלום.
// planId הוא טביעת אצבע של התוצאה: אם משהו השתנה בחנות מאז התצוגה, הוא יהיה שונה
function buildImportPlan({ rows, products, categories, mode }) {
  const byName = new Map();
  for (const product of products) {
    const key = nameKey(product.product_name);
    byName.set(key, [...(byName.get(key) || []), product]);
  }
  const context = {
    mode,
    byName,
    byId: new Map(products.map((product) => [product.product_id, product])),
    categoryByName: new Map(categories.map((category) => [nameKey(category.category_name), category])),
    categoryById: new Map(categories.map((category) => [category.category_id, category])),
    seen: new Set(),
  };
  const items = rows.map((row) => planRow(row, context));
  const counts = { new: 0, update: 0, same: 0, error: 0 };
  for (const item of items) counts[item.status] += 1;
  const planId = crypto.createHash("sha256").update(JSON.stringify([mode, items])).digest("hex");
  return { planId, counts, items };
}

// שמות העמודות נלקחים מכאן ולא מהבקשה
const COLUMNS = {
  product_name: "product_name",
  category: "category_id",
  price: "price",
  quantity_in_stock: "quantity_in_stock",
  recommended_quantity: "recommended_quantity",
};

// שומר את השורות החדשות והמעודכנות. שורות עם שגיאה לא נשמרות
async function saveImportPlan(connection, storeId, plan, categories) {
  const categoryIds = new Map(categories.map((category) => [category.category_name, category.category_id]));
  for (const item of plan.items) {
    if (item.status !== "new" && item.status !== "update") continue;
    const columns = item.changes.map(({ field }) => COLUMNS[field]);
    const values = item.changes.map(({ field, to }) => (field === "category" ? categoryIds.get(to) : to));
    if (item.status === "new") {
      await connection.query(
        `INSERT INTO products (store_id, product_name, ${columns.join(", ")}) VALUES (?, ?, ${columns.map(() => "?").join(", ")})`,
        [storeId, item.product_name, ...values]
      );
    } else {
      await connection.query(
        `UPDATE products SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE product_id = ? AND store_id = ?`,
        [...values, item.product_id, storeId]
      );
    }
  }
}

module.exports = { MAX_IMPORT_ROWS, MAX_PRICE, MODES, buildImportPlan, saveImportPlan, parseNumber, isCount };
