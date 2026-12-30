// בדיקות שלא צריכות מסד נתונים
const test = require("node:test");
const assert = require("node:assert/strict");
const { isValidNewPassword, parseQuantity } = require("../utils/validation");
const { sanitizeEmailInput } = require("../utils/normalizeEmail");
const { isValidIsraeliId } = require("../middlewares/isValidIsraeliId");
const { buildImportPlan, parseNumber } = require("../utils/productImport");

test("כמות: רק מספר שלם וחיובי", () => {
  assert.equal(parseQuantity(3), 3);
  assert.equal(parseQuantity("4"), 4);
  for (const bad of [-5, 0, 1.5, "", "abc", null, undefined, NaN, true, [2], 1e9]) {
    assert.equal(parseQuantity(bad), null, String(bad));
  }
});

test("קובץ מלאי: מספרים", () => {
  for (const [value, expected] of [[5, 5], ["1,234.50", 1234.5], ["₪ 12.5", 12.5], ["\u200F7", 7], ["", null], [null, null], [undefined, null]]) {
    assert.equal(parseNumber(value), expected, String(value));
  }
  for (const bad of ["12,5", "abc", "1e5", "0x10", true, {}, "1.2.3"]) assert.ok(Number.isNaN(parseNumber(bad)), String(bad));
});

test("קובץ מלאי: מה כל שורה תשנה", () => {
  const categories = [{ category_id: 1, category_name: "לבית" }];
  const product = (product_id, product_name) =>
    ({ product_id, product_name, category_id: null, price: "10.00", quantity_in_stock: 5, recommended_quantity: 10 });
  const products = [product(1, "כוס"), product(2, "כפול"), product(3, "כפול")];
  const plan = (rows, mode = "set") => buildImportPlan({ rows, products, categories, mode });
  const only = (row, mode) => plan([row], mode).items[0];

  assert.deepEqual(only({ product_name: " כוס ", quantity: 8 }).changes, [{ field: "quantity_in_stock", from: 5, to: 8 }]);
  assert.deepEqual(only({ product_name: "כוס", quantity: 8 }, "add").changes, [{ field: "quantity_in_stock", from: 5, to: 13 }]);
  assert.equal(only({ product_name: "כוס", quantity: 0 }).changes[0].to, 0);
  assert.equal(only({ product_name: "כוס", price: "10", quantity: "" }).status, "same");
  assert.equal(only({ product_id: 1, product_name: "ספל" }).changes[0].to, "ספל");
  assert.equal(only({ product_name: "חדש", price: 3, category: "לבית" }).status, "new");
  assert.equal(only({ product_name: "חדש", quantity: 3 }).status, "error");
  for (const bad of [
    { product_name: "כפול", quantity: 1 }, { product_id: 99, quantity: 1 }, { quantity: 1 }, null,
    { product_name: "כוס", quantity: -1 }, { product_name: "כוס", quantity: 1.5 }, { product_name: "כוס", quantity: "הרבה" },
    { product_name: "כוס", price: -1 }, { product_name: "כוס", price: "x" }, { product_name: "כוס", category: "אין" },
    { product_name: "א".repeat(101), price: 1 }, { product_name: "כוס", quantity: 2147483647 + 1 },
  ]) assert.equal(only(bad).status, "error", JSON.stringify(bad));
  assert.equal(plan([{ product_name: "כוס", quantity: 1 }, { product_id: 1, quantity: 2 }]).items[1].status, "error");
  assert.notEqual(plan([{ product_name: "כוס", quantity: 1 }]).planId, plan([{ product_name: "כוס", quantity: 2 }]).planId);
});

test("סיסמה: מחרוזת של 6 תווים לפחות", () => {
  assert.equal(isValidNewPassword("123456"), true);
  for (const bad of ["12345", "", undefined, null, 123456, {}]) {
    assert.equal(isValidNewPassword(bad), false);
  }
});

test("מייל: ניקוי תווים נסתרים ואותיות גדולות", () => {
  assert.equal(sanitizeEmailInput("\u200F User@Example.com ").email, "user@example.com");
  assert.equal(sanitizeEmailInput("not-an-email").valid, false);
  assert.equal(sanitizeEmailInput(undefined).valid, false);
});

test("תעודת זהות: ספרת ביקורת", () => {
  assert.equal(isValidIsraeliId("111111118"), true);
  assert.equal(isValidIsraeliId("111111111"), false);
});
