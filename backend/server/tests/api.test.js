// בדיקות של ה-API מול מסד נתונים. הן מוחקות נתונים!
// לכן הן רצות רק מול מסד ששמו מסתיים ב-_test, ואחרת מדלגות.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const testDb = process.env.TEST_DB_NAME || "";
const enabled = testDb.endsWith("_test");

test("API", { skip: enabled ? false : "הגדר TEST_DB_NAME למסד ששמו מסתיים ב-_test" }, async (t) => {
  process.env.DB_NAME = testDb;
  process.env.SECRET_KEY = "test-secret";
  process.env.ADMIN_EMAIL = "admin@example.com";
  process.env.AUTH_RATE_LIMIT = "1000";
  process.env.CODE_RATE_LIMIT = "3";
  process.env.EMAIL_USER = "";
  process.env.EMAIL_PASS = "";

  // בונה את הטבלאות במסד ריק, ומריץ עדכונים חדשים במסד קיים
  const { migrate } = require("../scripts/migrate");
  await migrate();
  assert.deepEqual(await migrate(), []); // הרצה נוספת לא משנה כלום

  const db = require("../config/database");
  const app = require("../server");
  const [[{ name }]] = await db.promise().query("SELECT DATABASE() AS name");
  assert.equal(name, testDb);

  for (const table of ["cartitems", "invoiceitems", "invoices", "passwordresets", "users", "customers", "products", "categories"]) {
    await db.promise().query(`DELETE FROM ${table}`);
  }
  await db.promise().query("DELETE FROM stores WHERE slug <> 'main'");
  await db.promise().query("UPDATE stores SET demo_notice = 1, is_locked = 0, access_code = NULL, theme = DEFAULT, accent_color = NULL, logo = NULL, logo_type = NULL, logo_version = NULL");
  const server = app.listen(0);
  const root = `http://localhost:${server.address().port}`;
  t.after(() => {
    server.close();
    server.closeAllConnections();
    db.end();
  });

  // כל הבדיקות פונות לחנות main, אלא אם נמסרה חנות אחרת
  const call = async (method, path, { token, body, store = "main", code } = {}) => {
    const response = await fetch(`${root}/stores/${store}${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(code ? { "X-Store-Code": code } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
  const register = (email, identity_number) =>
    call("POST", "/register", { body: { first_name: "בדיקה", last_name: "לקוח", identity_number, email, password: "Test1234" } });
  const login = async (identifier) => (await call("POST", "/login", { body: { identifier, password: "Test1234" } })).body.token;
  const stockOf = async (id) => (await call("GET", "/api/products")).body.find((p) => p.product_id === id).quantity_in_stock;

  await t.test("המבנה למסד בענן זהה לתוצאת העדכונים", async () => {
    const sql = fs.readFileSync(path.join(__dirname, "../../../database/cloud_schema.sql"), "utf8");
    const cloudTables = sql.match(/^CREATE TABLE [\s\S]*?;$/gm).map((table) => table.replace(" /*T![auto_id_cache] AUTO_ID_CACHE=1 */;", ""));
    const included = /^-- Includes: (.+)$/m.exec(sql)[1].split(", ");
    const [applied] = await db.promise().query("SELECT filename FROM schema_migrations ORDER BY filename");
    // עדכון חדש רץ בענן אחרי הקובץ, ולכן משווים רק כשהקובץ כולל את כולם
    if (applied.length !== included.length) return;
    assert.deepEqual(applied.map((row) => row.filename), included);
    const [tables] = await db.promise().query("SHOW TABLES");
    assert.equal(cloudTables.length, tables.length - 1); // בלי schema_migrations
    for (const table of cloudTables) {
      const name = /`(\w+)`/.exec(table)[1];
      const [[real]] = await db.promise().query("SHOW CREATE TABLE ??", [name]);
      assert.equal(table, real["Create Table"].replace(/ AUTO_INCREMENT=\d+/, ""));
    }
  });

  await t.test("השרת והמסד מדברים באותה שעה, ובדיקת החיים עובדת", async () => {
    const [[{ now }]] = await db.promise().query("SELECT NOW() AS now");
    assert.ok(Math.abs(Date.now() - now.getTime()) < 5000);
    assert.equal((await fetch(`${root}/health`)).status, 200);
  });

  assert.equal((await register("a@example.com", "111111118")).status, 201);
  assert.equal((await register("b@example.com", "222222226")).status, 201);
  assert.equal((await register("admin@example.com", "333333334")).status, 201);
  const a = await login("a@example.com");
  const b = await login("222222226");

  // המיילים לא נשלחים באמת בבדיקות, אלא נשמרים כאן
  const mails = [];
  require("../utils/mailer").sendMail = async (mail) => mails.push(mail);
  // מנהל נכנס כמו כל לקוח, ואז עובר למצב מנהל
  const adminCustomer = await login("admin@example.com");
  const enterAdmin = (token, deviceToken, store) => call("POST", "/api/admin/enter", { token, body: { deviceToken }, store });
  const adminLogin = (deviceToken) => enterAdmin(adminCustomer, deviceToken);
  const lastCode = () => /admin-verify\/([0-9a-f]{64})/.exec(mails.at(-1).html)[1];
  let admin;

  await t.test("כניסת מנהל דורשת קישור מהמייל בדפדפן חדש", async () => {
    const first = await adminLogin();
    assert.equal(first.status, 202);
    assert.equal(first.body.token, undefined);
    assert.equal(mails.length, 1);
    assert.equal(mails[0].to, "admin@example.com");
    assert.equal((await adminLogin("not-a-token")).status, 202);
    assert.equal(mails.length, 1); // לא שולחים שוב באותה דקה

    const code = /admin-verify\/([0-9a-f]{64})/.exec(mails[0].html)[1];
    assert.equal((await call("POST", "/api/admin/verify-link", { body: { code: "wrong" } })).status, 400);
    const verified = await call("POST", "/api/admin/verify-link", { body: { code } });
    assert.equal(verified.status, 200);
    admin = verified.body.token;
    assert.equal((await call("GET", "/api/admin/orders", { token: admin })).status, 200);
    assert.equal((await call("POST", "/api/admin/verify-link", { body: { code } })).status, 400);

    const { deviceToken } = verified.body;
    assert.ok((await adminLogin(deviceToken)).body.token);
    assert.equal((await call("GET", "/api/admin/orders", { token: deviceToken })).status, 403);
    assert.equal((await enterAdmin(undefined, deviceToken)).status, 401);
    assert.equal((await enterAdmin(a, deviceToken)).status, 403);
    assert.equal((await enterAdmin(admin, deviceToken)).status, 403); // צריך כניסה רגילה, לא טוקן מנהל
    assert.equal((await fetch(`${root}/stores/main/api/admin/login`, { method: "POST" })).status, 404);
    assert.equal((await call("POST", "/verify-token", { token: adminCustomer })).body.canManage, true);
    assert.equal((await call("POST", "/verify-token", { token: a })).body.canManage, false);
  });

  await t.test("בקשות בלי סיסמה לא מפילות את השרת", async () => {
    assert.equal((await call("POST", "/login", { body: { identifier: "a@example.com" } })).status, 400);
    assert.equal((await call("POST", "/login", { body: { identifier: "a@example.com", password: 5 } })).status, 400);
    assert.equal((await call("POST", "/register", { body: { email: "x@example.com" } })).status, 400);
    assert.equal((await call("POST", "/api/reset-password/abc", { body: {} })).status, 400);
    assert.equal((await call("GET", "/api/products")).status, 200);
  });

  await t.test("הרשמה כפולה נדחית", async () => {
    assert.equal((await register("a@example.com", "999999998")).status, 409);
    assert.equal((await register("z@example.com", "111111118")).status, 409);
    assert.equal((await register("z@example.com", "111111111")).status, 400);
    assert.equal((await register("z@example.com", "3")).status, 400);
  });

  let productId;
  await t.test("מנהל: קטגוריה ומוצר עם תמונה וכמות מומלצת", async () => {
    assert.equal((await call("POST", "/api/admin/categories", { token: a, body: { category_name: "ספרים" } })).status, 403);
    assert.equal((await call("POST", "/api/admin/categories", { token: admin, body: { category_name: "ספרים" } })).status, 201);
    assert.equal((await call("POST", "/api/admin/categories", { token: admin, body: { category_name: "ספרים" } })).status, 409);
    const product = { name: "ספר", price: "19.90", quantity: "50", image_url: "https://example.com/a.png", recommended_quantity: 60 };
    assert.equal((await call("POST", "/api/admin/products", { token: admin, body: product })).status, 201);
    assert.equal((await call("POST", "/api/admin/products", { token: admin, body: { ...product, price: "-1" } })).status, 400);
    const saved = (await call("GET", "/api/products")).body[0];
    productId = saved.product_id;
    assert.equal(saved.image_url, product.image_url);
    assert.equal(saved.recommended_quantity, 60);
  });

  await t.test("כמות לא תקינה נדחית", async () => {
    for (const quantity of [-5, 0, 1.5, "abc", undefined]) {
      assert.equal((await call("POST", "/updateCart", { token: a, body: { product_id: productId, quantity } })).status, 400);
      assert.equal((await call("PUT", "/api/updateCartItem", { token: a, body: { product_id: productId, quantity } })).status, 400);
    }
  });

  await t.test("אי אפשר להכניס לסל יותר ממה שיש במלאי", async () => {
    const add = (quantity) => call("POST", "/updateCart", { token: a, body: { product_id: productId, quantity } });
    assert.equal((await add(51)).body.available, 50);
    assert.equal((await add(30)).status, 200);
    assert.equal((await add(21)).status, 409);
    assert.equal((await call("PUT", "/api/updateCartItem", { token: a, body: { product_id: productId, quantity: 51 } })).status, 409);
    assert.equal((await call("POST", "/updateCart", { token: a, body: { product_id: 999999, quantity: 1 } })).status, 404);
    await call("DELETE", "/api/clearCart", { token: a });
  });

  let invoiceId;
  await t.test("הזמנה: סכום, מלאי וריקון הסל", async () => {
    await call("POST", "/updateCart", { token: a, body: { product_id: productId, quantity: 3 } });
    const order = await call("POST", "/api/checkout", { token: a });
    assert.equal(order.body.success, true);
    invoiceId = order.body.invoiceId;
    const { invoices } = (await call("GET", "/api/invoices", { token: a })).body;
    assert.equal(invoices[0].total_amount, "59.70");
    assert.equal(await stockOf(productId), 47);
    assert.equal((await call("GET", "/api/cart", { token: a })).body.cartItems.length, 0);
    assert.equal((await call("POST", "/api/checkout", { token: a })).status, 400);
  });

  await t.test("לקוח רואה רק חשבוניות שלו", async () => {
    assert.equal((await call("GET", `/api/invoice/${invoiceId}/items`, { token: a })).status, 200);
    assert.equal((await call("GET", `/api/invoice/${invoiceId}/items`, { token: b })).status, 404);
    assert.equal((await call("GET", "/api/cart", { token: admin })).status, 403);
  });

  await t.test("הזמנות במקביל לא מפריעות זו לזו", async () => {
    // כמות שגדולה מהמלאי נכנסת ישירות למסד, כמו כשהמלאי יורד אחרי שהמוצר כבר בסל
    await db.promise().query(
      "INSERT INTO cartitems (store_id, customer_id, product_id, quantity) SELECT store_id, customer_id, ?, 9999 FROM customers WHERE email = 'b@example.com'",
      [productId]
    );
    for (let i = 0; i < 10; i++) {
      await call("POST", "/updateCart", { token: a, body: { product_id: productId, quantity: 1 } });
      const [ok, fail] = await Promise.all([
        call("POST", "/api/checkout", { token: a }),
        call("POST", "/api/checkout", { token: b }),
      ]);
      assert.equal(ok.status, 200);
      assert.equal(fail.status, 409);
      const { invoices } = (await call("GET", "/api/invoices", { token: a })).body;
      assert.ok(invoices.some((invoice) => invoice.invoice_id === ok.body.invoiceId));
    }
    assert.equal(await stockOf(productId), 37);
  });

  await t.test("שני לקוחות לא קונים את אותו פריט אחרון", async () => {
    await db.promise().query("UPDATE products SET quantity_in_stock = 1 WHERE product_id = ?", [productId]);
    await call("PUT", "/api/updateCartItem", { token: b, body: { product_id: productId, quantity: 1 } });
    await call("POST", "/updateCart", { token: a, body: { product_id: productId, quantity: 1 } });
    const results = await Promise.all([a, b].map((token) => call("POST", "/api/checkout", { token })));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await stockOf(productId), 0);
  });

  await t.test("מנהל: ביטול הזמנה מחזיר מלאי פעם אחת", async () => {
    const url = `/api/admin/orders/${invoiceId}/status`;
    assert.equal((await call("PUT", url, { token: a, body: { status: "Paid" } })).status, 403);
    assert.equal((await call("PUT", url, { token: admin, body: { status: "Paid" } })).status, 200);
    assert.equal((await call("PUT", url, { token: admin, body: { status: "Canceled" } })).status, 200);
    assert.equal((await call("PUT", url, { token: admin, body: { status: "Canceled" } })).status, 200);
    assert.equal((await call("PUT", url, { token: admin, body: { status: "Paid" } })).status, 409);
    assert.equal(await stockOf(productId), 3);
  });

  await t.test("מנהל: דוחות לא סופרים הזמנות שבוטלו", async () => {
    const { summary, topProducts, lowStock } = (await call("GET", "/api/admin/reports", { token: admin })).body;
    assert.equal(summary.orders_count, 11);
    assert.equal(summary.canceled_count, 1);
    assert.equal(Number(topProducts[0].units_sold), 11);
    assert.equal(lowStock.length, 1);
  });

  await t.test("מנהל: מחיקה של מוצר או לקוח שיש להם הזמנות נחסמת בהודעה ברורה", async () => {
    const product = await call("DELETE", `/api/admin/products/${productId}`, { token: admin });
    assert.equal(product.status, 409);
    assert.match(product.body.message, /שכבר נמכר/);
    const customer = (await call("GET", "/api/admin/customers", { token: admin })).body.find((c) => c.email === "a@example.com");
    assert.equal((await call("DELETE", `/api/admin/customers/${customer.customer_id}`, { token: admin })).status, 409);
  });

  await t.test("לקוח שהמנהל הוסיף יכול לקבוע סיסמה בקישור האיפוס", async () => {
    const customer = { first_name: "חדש", last_name: "לקוח", email: "new@example.com", identity_number: "" };
    assert.equal((await call("POST", "/api/admin/customers", { token: admin, body: customer })).status, 201);
    await db.promise().query("INSERT INTO passwordresets (store_id, email, token) VALUES (1, 'new@example.com', 'tok')");
    assert.equal((await call("POST", "/api/reset-password/tok", { body: { password: "Test1234" } })).status, 200);
    assert.equal((await call("POST", "/api/reset-password/tok", { body: { password: "Test1234" } })).status, 400);
    assert.ok(await login("new@example.com"));
  });

  await t.test("שינוי תעודת זהות מעדכן גם את הכניסה, ובכפילות שום דבר לא משתנה", async () => {
    const { customer_id: id } = (await call("GET", "/api/admin/customers", { token: admin })).body.find((c) => c.email === "new@example.com");
    const save = (identity_number) =>
      call("PUT", `/api/admin/customers/${id}`, { token: admin, body: { first_name: "חדש", last_name: "לקוח", email: "new@example.com", identity_number } });
    assert.equal((await save("444444442")).status, 200);
    assert.ok(await login("444444442"));
    assert.equal((await save("222222226")).status, 409);
    assert.ok(await login("444444442"));
  });

  await t.test("קטגוריות: שינוי שם, ומחיקה שלא מוחקת מוצרים", async () => {
    const find = async (name) => (await call("GET", "/api/categories")).body.find((category) => category.category_name === name);
    const product = async () => (await call("GET", "/api/products")).body.find((item) => item.product_id === productId);
    const before = await product();
    await call("POST", "/api/admin/categories", { token: admin, body: { category_name: "זמנית" } });
    const { category_id: id } = await find("זמנית");
    const url = `/api/admin/categories/${id}`;
    const rename = (category_name, token = admin) => call("PUT", url, { token, body: { category_name } });
    const remove = (expected_products, token = admin) => call("DELETE", url, { token, body: { expected_products } });

    assert.equal((await rename("x", a)).status, 403);
    assert.equal((await remove(0, a)).status, 403);
    assert.equal((await rename("  ")).status, 400);
    assert.equal((await rename("א".repeat(51))).status, 400);
    assert.equal((await rename("ספרים")).status, 409);
    assert.equal((await rename(" חדשה ")).status, 200);
    assert.equal((await rename("חדשה")).status, 200); // אותו שם אינו שגיאה
    assert.equal((await find("חדשה")).category_id, id);
    assert.equal((await call("PUT", "/api/admin/categories/999999", { token: admin, body: { category_name: "x" } })).status, 404);

    await db.promise().query("UPDATE products SET category_id = ? WHERE product_id = ?", [id, productId]);
    assert.equal((await remove(undefined)).status, 400);
    assert.equal((await remove(0)).status, 409); // מוצר נוסף לקטגוריה אחרי שהמסך נטען
    assert.equal((await product()).category_id, id);
    assert.equal((await remove(1)).status, 200);
    assert.equal(await find("חדשה"), undefined);
    assert.deepEqual([(await product()).category_id, (await product()).quantity_in_stock], [null, before.quantity_in_stock]);
    assert.equal((await remove(0)).status, 404);
    await db.promise().query("UPDATE products SET category_id = ? WHERE product_id = ?", [before.category_id, productId]);
  });

  await t.test("עריכת מוצר: מהירה, ובלי לדרוס מכירות", async () => {
    const url = `/api/admin/products/${productId}`;
    const patch = (body, options = {}) => call("PATCH", url, { token: admin, body, ...options });
    const saved = async () => (await call("GET", "/api/products")).body.find((product) => product.product_id === productId);
    const original = await saved();
    const stock = original.quantity_in_stock;

    assert.equal((await patch({ price: 1 }, { token: a })).status, 403);
    for (const bad of [{}, { price: "" }, { price: -1 }, { price: "x" }, { price: null }, { quantity_in_stock: 1 },
      { quantity_in_stock: 1.5, expected_quantity: stock }, { quantity_in_stock: -1, expected_quantity: stock }, { product_name: "x" }]) {
      assert.equal((await patch(bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await call("PATCH", "/api/admin/products/999999", { token: admin, body: { price: 1 } })).status, 404);

    assert.equal((await patch({ price: "21.90" })).status, 200);
    assert.equal((await patch({ quantity_in_stock: String(stock + 4), expected_quantity: stock })).status, 200);
    assert.deepEqual(await saved(), { ...original, price: "21.90", quantity_in_stock: stock + 4, updated_at: (await saved()).updated_at });

    // המסך עדיין מראה את המלאי הישן
    assert.equal((await patch({ quantity_in_stock: 100, expected_quantity: stock })).status, 409);
    const form = { ...original, price: "19.90", expected_quantity: stock };
    assert.equal((await call("PUT", url, { token: admin, body: { ...form, quantity_in_stock: 100 } })).status, 409);
    assert.equal((await saved()).price, "21.90");
    // שינוי מחיר בחלון העריכה לא מחזיר את המלאי הישן
    assert.equal((await call("PUT", url, { token: admin, body: form })).status, 200);
    assert.deepEqual([(await saved()).price, (await saved()).quantity_in_stock], ["19.90", stock + 4]);
    await patch({ quantity_in_stock: stock, expected_quantity: stock + 4 });
  });

  await t.test("עדכון מלאי מקובץ: תצוגה מקדימה ושמירה", async () => {
    const send = (body, options = {}) => call("POST", "/api/admin/products/import", { token: admin, body, ...options });
    const productCount = async () => (await call("GET", "/api/products")).body.length;
    const before = await stockOf(productId);
    const countBefore = await productCount();
    const rows = [
      { row: 2, product_name: "ספר", quantity: 20, price: "25.50" },
      { row: 3, product_name: "מחברת", price: 5, quantity: 7, category: "ספרים" },
      { row: 4, product_name: "עט", quantity: "הרבה", price: 1 },
    ];

    assert.equal((await send({ rows }, { token: a })).status, 403);
    for (const bad of [{}, { rows: [] }, { rows: "x" }, { rows, mode: "x" }, { rows: Array(2001).fill(rows[0]) }]) {
      assert.equal((await send(bad)).status, 400);
    }

    const preview = await send({ rows });
    assert.deepEqual(preview.body.counts, { new: 1, update: 1, same: 0, error: 1 });
    assert.equal(await stockOf(productId), before); // תצוגה לא שומרת
    assert.equal((await send({ rows, planId: "wrong" })).status, 409);

    // מכירה בין התצוגה לשמירה מחייבת אישור מחדש
    await db.promise().query("UPDATE products SET quantity_in_stock = quantity_in_stock + 1 WHERE product_id = ?", [productId]);
    const stale = await send({ rows, planId: preview.body.planId });
    assert.equal(stale.status, 409);
    assert.equal(await stockOf(productId), before + 1);
    assert.equal(await productCount(), countBefore);

    assert.equal((await send({ rows, planId: stale.body.plan.planId })).status, 200);
    const products = (await call("GET", "/api/products")).body;
    const book = products.find((product) => product.product_id === productId);
    assert.deepEqual([book.quantity_in_stock, book.price, book.recommended_quantity], [20, "25.50", 60]);
    const notebook = products.find((product) => product.product_name === "מחברת");
    assert.deepEqual([notebook.quantity_in_stock, notebook.price, notebook.recommended_quantity], [7, "5.00", 10]);
    assert.ok(notebook.category_id);
    assert.equal(products.length, countBefore + 1); // השורה השגויה לא נשמרה

    // סחורה שהגיעה מתווספת פעם אחת, גם אם לוחצים פעמיים על שמירה
    const delivery = { rows: [{ product_id: productId, quantity: 5 }], mode: "add" };
    const { planId } = (await send(delivery)).body;
    const results = await Promise.all([send({ ...delivery, planId }), send({ ...delivery, planId })]);
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    assert.equal(await stockOf(productId), 25);

    // קובץ גדול עובר, ושמות גדולים בנתיב אחר עדיין מוגבלים
    const many = Array.from({ length: 2000 }, (_, i) => ({ row: i + 2, product_name: `מוצר בדיקה ארוך מספר ${i}`, price: 1, quantity: 1 }));
    assert.equal((await send({ rows: many })).body.counts.new, 2000);
    assert.equal((await call("POST", "/api/admin/categories", { token: admin, body: { category_name: "x".repeat(200000) } })).status, 413);
    await db.promise().query("DELETE FROM products WHERE product_id = ?", [notebook.product_id]);
  });

  await t.test("מנהל חנות: מינוי, אימות מייל, אימות דו-שלבי וביטול", async () => {
    const customers = (await call("GET", "/api/admin/customers", { token: admin })).body;
    const idOf = (email) => customers.find((customer) => customer.email === email).customer_id;
    const [bId, aId] = [idOf("b@example.com"), idOf("a@example.com")];
    const appoint = (token, id, is_manager) => call("PUT", `/api/admin/customers/${id}/manager`, { token, body: { is_manager } });

    assert.equal((await enterAdmin(b)).status, 403);
    assert.equal((await appoint(b, bId, true)).status, 403);
    assert.equal((await appoint(admin, bId, "yes")).status, 400);
    assert.equal((await appoint(admin, 999999, true)).status, 404);
    assert.equal((await appoint(admin, bId, true)).status, 200);
    assert.equal((await call("POST", "/verify-token", { token: b })).body.canManage, true);

    // גם כשהאימות הדו-שלבי כבוי, הכניסה הראשונה דורשת אימות מייל
    await db.promise().query("UPDATE customers SET two_step_login = 0 WHERE customer_id = ?", [bId]);
    const first = await enterAdmin(b);
    assert.equal(first.status, 202);
    assert.equal(first.body.token, undefined);
    assert.equal(mails.at(-1).to, "b@example.com");
    const { token: manager, deviceToken } = (await call("POST", "/api/admin/verify-link", { body: { code: lastCode() } })).body;
    assert.equal((await call("GET", "/api/admin/orders", { token: manager })).status, 200);
    assert.equal((await call("GET", "/api/admin/verify", { token: manager })).body.admin.isMainAdmin, false);

    // רק המנהל הראשי ממנה מנהלים, ושדה is_manager בעריכת לקוח לא משפיע
    assert.equal((await appoint(manager, aId, true)).status, 403);
    const customerA = customers.find((customer) => customer.customer_id === aId);
    await call("PUT", `/api/admin/customers/${aId}`, { token: manager, body: { ...customerA, is_manager: 1 } });
    assert.equal((await enterAdmin(a)).status, 403);

    const twoStep = (enabled) => call("PUT", "/api/admin/two-step", { token: manager, body: { enabled } });
    assert.ok((await enterAdmin(b)).body.token);
    assert.equal((await twoStep("no")).status, 400);
    assert.equal((await twoStep(true)).status, 200);
    assert.equal((await enterAdmin(b)).status, 202);
    assert.equal(mails.at(-1).to, "b@example.com");
    const oldCode = lastCode();
    assert.ok((await enterAdmin(b, deviceToken)).body.token);
    assert.equal((await adminLogin(deviceToken)).body.token, undefined); // אישור הדפדפן שייך למנהל אחד
    assert.equal((await twoStep(false)).status, 200);

    // מייל שהוחלף מבטל את האימות. עריכה בלי החלפת מייל לא
    const customerB = customers.find((customer) => customer.customer_id === bId);
    const editB = (email) => call("PUT", `/api/admin/customers/${bId}`, { token: admin, body: { ...customerB, email } });
    await editB("b@example.com");
    assert.equal((await call("GET", "/api/admin/orders", { token: manager })).status, 200);
    await editB("b2@example.com");
    assert.equal((await call("GET", "/api/admin/orders", { token: manager })).status, 403);
    assert.equal((await call("POST", "/api/admin/verify-link", { body: { code: oldCode } })).status, 400);
    await editB("b@example.com");
    await db.promise().query("UPDATE customers SET email_verified_at = NOW() WHERE customer_id = ?", [bId]);
    assert.equal((await call("GET", "/api/admin/orders", { token: manager })).status, 200);

    // ביטול המינוי תופס מיד, גם אם המנהל כבר מחובר
    assert.equal((await appoint(admin, bId, false)).status, 200);
    assert.equal((await call("GET", "/api/admin/orders", { token: manager })).status, 403);
    assert.equal((await enterAdmin(b, deviceToken)).status, 403);
  });

  await t.test("הפרדה מלאה בין חנויות", async (t) => {
    const [{ insertId: otherStoreId }] = await db.promise().query("INSERT INTO stores (slug, store_name) VALUES ('other', 'חנות אחרת')");
    const other = (method, path, options) => call(method, path, { ...options, store: "other" });
    const person = { first_name: "בדיקה", last_name: "אחרת", identity_number: "111111118", email: "a@example.com", password: "Other1234" };
    const [[mainCustomer]] = await db.promise().query("SELECT customer_id FROM customers WHERE store_id = 1 AND email = 'a@example.com'");
    let otherToken, otherAdmin;

    await t.test("כתובת של חנות", async () => {
      assert.equal((await other("GET", "/")).body.store_name, "חנות אחרת");
      assert.equal((await call("GET", "/api/products", { store: "missing" })).status, 404);
      assert.equal((await fetch(`${root}/api/products`)).status, 404);
      await db.promise().query("UPDATE stores SET is_active = 0 WHERE slug = 'other'");
      assert.equal((await other("GET", "/api/products")).status, 404);
      await db.promise().query("UPDATE stores SET is_active = 1 WHERE slug = 'other'");
    });

    await t.test("חשבון לקוח נפרד בכל חנות", async () => {
      assert.equal((await other("POST", "/login", { body: { identifier: person.email, password: "Test1234" } })).status, 400);
      assert.equal((await other("POST", "/register", { body: person })).status, 201);
      assert.equal((await other("POST", "/register", { body: person })).status, 409);
      assert.equal((await other("POST", "/login", { body: { identifier: person.email, password: "Test1234" } })).status, 400);
      assert.equal((await call("POST", "/login", { body: { identifier: person.email, password: "Other1234" } })).status, 400);
      otherToken = (await other("POST", "/login", { body: { identifier: "111111118", password: "Other1234" } })).body.token;
      assert.equal((await other("POST", "/verify-token", { token: otherToken })).body.userName, "בדיקה אחרת");
      assert.equal((await call("POST", "/verify-token", { token: a })).body.userName, "בדיקה לקוח");
    });

    await t.test("כניסה לחנות אחת לא תקפה בחנות אחרת", async () => {
      for (const path of ["/api/cart", "/api/invoices"]) {
        assert.equal((await other("GET", path, { token: a })).status, 403);
        assert.equal((await call("GET", path, { token: otherToken })).status, 403);
      }
      assert.equal((await other("POST", "/api/checkout", { token: a })).status, 403);
      for (const path of ["/api/admin/verify", "/api/admin/customers", "/api/admin/orders", "/api/admin/reports"]) {
        assert.equal((await other("GET", path, { token: admin })).status, 403);
      }
    });

    await t.test("כניסת מנהל וקישור במייל שייכים לחנות אחת", async () => {
      await other("POST", "/register", { body: { ...person, identity_number: "333333334", email: "admin@example.com" } });
      const before = mails.length;
      const otherCustomer = (await other("POST", "/login", { body: { identifier: "admin@example.com", password: "Other1234" } })).body.token;
      assert.equal((await enterAdmin(adminCustomer, undefined, "other")).status, 403);
      assert.equal((await enterAdmin(otherCustomer, undefined, "other")).status, 202);
      assert.equal(mails.length, before + 1);
      const code = /\/other\/admin-verify\/([0-9a-f]{64})/.exec(mails.at(-1).html)[1];
      const verified = await other("POST", "/api/admin/verify-link", { body: { code } });
      otherAdmin = verified.body.token;
      assert.equal((await other("GET", "/api/admin/verify", { token: otherAdmin })).status, 200);
      assert.equal((await call("GET", "/api/admin/verify", { token: otherAdmin })).status, 403);

      // קישור של חנות אחת לא עובד בחנות אחרת, וגם אישור הדפדפן לא
      const { sendAdminLink } = require("../utils/adminLinks");
      await sendAdminLink({ store_id: 987, email: "admin@example.com" }, { store_id: 987, slug: "x" });
      const foreign = /admin-verify\/([0-9a-f]{64})/.exec(mails.at(-1).html)[1];
      assert.equal((await call("POST", "/api/admin/verify-link", { body: { code: foreign } })).status, 400);
      const { status, body } = await adminLogin(verified.body.deviceToken);
      assert.equal(status, 202);
      assert.equal(body.token, undefined);
    });

    await t.test("מנהל לא רואה ולא משנה נתונים של חנות אחרת", async () => {
      assert.deepEqual((await other("GET", "/api/products")).body, []);
      assert.deepEqual((await other("GET", "/api/categories")).body, []);
      assert.deepEqual((await other("GET", "/api/admin/orders", { token: otherAdmin })).body, []);
      assert.deepEqual((await other("GET", `/api/admin/orders/${invoiceId}/items`, { token: otherAdmin })).body, []);
      const customers = (await other("GET", "/api/admin/customers", { token: otherAdmin })).body;
      assert.ok(customers.length === 2 && customers.every((customer) => customer.store_id === otherStoreId));
      const reports = (await other("GET", "/api/admin/reports", { token: otherAdmin })).body;
      assert.equal(reports.summary.orders_count, 0);
      assert.deepEqual([reports.topProducts, reports.lowStock], [[], []]);

      const product = { name: "נגנב", price: 1, quantity: 1 };
      const customer = { first_name: "נגנב", last_name: "נגנב" };
      const [ownCategory] = (await call("GET", "/api/categories")).body;
      const attempts = [
        ["PUT", `/api/admin/categories/${ownCategory.category_id}`, { category_name: "נגנב" }],
        ["DELETE", `/api/admin/categories/${ownCategory.category_id}`, { expected_products: 0 }],
        ["PUT", `/api/admin/products/${productId}`, product],
        ["PATCH", `/api/admin/products/${productId}`, { price: 1 }],
        ["DELETE", `/api/admin/products/${productId}`],
        ["PUT", `/api/admin/customers/${mainCustomer.customer_id}`, customer],
        ["DELETE", `/api/admin/customers/${mainCustomer.customer_id}`],
        ["PUT", `/api/admin/orders/${invoiceId}/status`, { status: "Paid" }],
      ];
      for (const [method, path, body] of attempts) {
        assert.equal((await other(method, path, { token: otherAdmin, body })).status, 404, `${method} ${path}`);
      }
      assert.equal((await call("GET", "/api/products")).body[0].product_name, "ספר");

      const stolen = await other("POST", "/api/admin/products/import", { token: otherAdmin, body: { rows: [{ product_id: productId, quantity: 0 }] } });
      assert.equal(stolen.body.items[0].status, "error");

      const [mainCategory] = (await call("GET", "/api/categories")).body;
      const linked = { ...product, category_id: mainCategory.category_id };
      assert.equal((await other("POST", "/api/admin/products", { token: otherAdmin, body: linked })).status, 400);
      // אותו שם קטגוריה מותר בשתי חנויות
      assert.equal((await other("POST", "/api/admin/categories", { token: otherAdmin, body: { category_name: "ספרים" } })).status, 201);
    });

    await t.test("אי אפשר לקנות מוצר של חנות אחרת", async () => {
      await db.promise().query("UPDATE products SET quantity_in_stock = 5 WHERE product_id = ?", [productId]);
      const body = { product_id: productId, quantity: 1 };
      assert.equal((await other("POST", "/updateCart", { token: otherToken, body })).status, 404);
      assert.equal((await other("PUT", "/api/updateCartItem", { token: otherToken, body })).status, 404);
      // גם אם הקוד טועה, המסד עצמו חוסם את הקשר
      const [[{ customer_id }]] = await db.promise().query("SELECT customer_id FROM customers WHERE store_id = ? LIMIT 1", [otherStoreId]);
      await assert.rejects(
        db.promise().query("INSERT INTO cartitems (store_id, customer_id, product_id, quantity) VALUES (?, ?, ?, 1)", [otherStoreId, customer_id, productId]),
        { code: "ER_NO_REFERENCED_ROW_2" }
      );
      await assert.rejects(db.promise().query("INSERT INTO categories (category_name) VALUES ('בלי חנות')"), { code: "ER_NO_DEFAULT_FOR_FIELD" });
    });

    await t.test("איפוס סיסמה משנה רק את החשבון בחנות שלו", async () => {
      await db.promise().query("INSERT INTO passwordresets (store_id, email, token) VALUES (?, 'a@example.com', 'other-tok')", [otherStoreId]);
      assert.equal((await call("POST", "/api/reset-password/other-tok", { body: { password: "Changed123" } })).status, 400);
      assert.equal((await other("POST", "/api/reset-password/other-tok", { body: { password: "Changed123" } })).status, 200);
      assert.equal((await other("POST", "/login", { body: { identifier: "a@example.com", password: "Changed123" } })).status, 200);
      assert.ok(await login("a@example.com"));
    });
  });

  await t.test("שורת הדגמה וחנות סגורה עם קוד", async () => {
    const save = (body, token = admin) => call("PUT", "/api/admin/settings", { token, body });
    const info = async () => (await call("GET", "/")).body;
    const CODE = "Friends-2026";

    // ברירת המחדל: החנות פתוחה עם שורת הדגמה, ורק מנהל משנה
    assert.deepEqual(await info(), { slug: "main", store_name: "החנות שלנו", demo_notice: true, is_locked: false, theme: "clean", accent_color: null, logo_version: null });
    assert.equal((await save({ isLocked: false }, a)).status, 403);
    assert.equal((await call("GET", "/api/admin/settings", { token: a })).status, 403);
    assert.equal((await save({ demoNotice: "no" })).status, 400);
    assert.equal((await save({ isLocked: true })).status, 400); // אין עדיין קוד
    for (const accessCode of ["abc", "קוד בעברית", "with space", 1234567]) {
      assert.equal((await save({ isLocked: true, accessCode })).status, 400);
    }
    assert.equal((await save({ demoNotice: false })).status, 200);
    assert.equal((await info()).demo_notice, false);
    const saved = await save({ demoNotice: true, isLocked: true, accessCode: CODE });
    assert.deepEqual(saved.body, { demoNotice: true, isLocked: true, accessCode: CODE });

    // בלי קוד הכול חסום, גם ללקוח מחובר וגם באותיות גדולות
    assert.equal((await info()).is_locked, true);
    assert.equal(JSON.stringify(await info()).includes(CODE), false);
    for (const path of ["/api/products", "/API/Products", "/api/categories", "/api/access", "/api/cart", "/api/invoices"]) {
      assert.equal((await call("GET", path, { token: a })).status, 423);
    }
    for (const path of ["/register", "/verify-token", "/updateCart", "/api/checkout", "/api/validatePayment"]) {
      assert.equal((await call("POST", path, { token: a, body: {} })).status, 423);
    }

    assert.equal((await call("GET", "/api/logo")).status, 404); // הלוגו מוצג גם במסך הקוד

    // עם הקוד הכול רגיל. חנות אחרת לא מושפעת
    assert.equal((await call("GET", "/api/access", { code: CODE })).status, 200);
    assert.equal((await call("GET", "/api/cart", { token: a, code: CODE })).status, 200);
    assert.equal((await call("GET", "/api/products", { store: "other" })).status, 200);

    // מנהל נכנס בלי הקוד ומקבל אותו
    const manager = await login("admin@example.com");
    assert.ok(manager);
    assert.equal((await enterAdmin(manager)).status, 202);
    assert.equal((await call("GET", "/api/admin/verify", { token: admin })).body.accessCode, CODE);
    assert.equal((await call("POST", "/api/forgot-password", { body: { email: "nobody@example.com" } })).status, 200);

    // קוד חדש חוסם את הקודם, ואי אפשר לנחש בלי סוף
    assert.equal((await save({ accessCode: "New-Code-1" })).status, 200);
    for (const code of [CODE, "guess-1", "guess-2"]) assert.equal((await call("GET", "/api/access", { code })).status, 423);
    assert.equal((await call("GET", "/api/access", { code: "New-Code-1" })).status, 429);
    assert.equal((await save({ isLocked: false })).status, 200);
    assert.equal((await call("GET", "/api/access")).status, 200);
  });

  await t.test("עיצוב החנות: עיצוב, צבע ולוגו", async () => {
    const save = (body, token = admin) => call("PUT", "/api/admin/design", { token, body });
    const design = async (store) => {
      const { theme, accent_color, logo_version } = (await call("GET", "/", { store })).body;
      return { theme, accent_color, logo_version };
    };
    const plain = { theme: "clean", accent_color: null, logo_version: null };
    const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(199 * 1024, 7)]);
    const logo = (store = "main") => fetch(`${root}/stores/${store}/api/logo`);

    assert.equal((await save({ theme: "homely", accentColor: null }, a)).status, 403);
    for (const bad of [
      { theme: "none", accentColor: null }, { theme: "clean" }, { theme: "clean", accentColor: "red" },
      { theme: "clean", accentColor: "#12345g" }, { theme: "clean", accentColor: null, logo: "" }, { theme: "clean", accentColor: null, logo: 5 },
      { theme: "clean", accentColor: null, logo: Buffer.from("<svg onload='x'/>").toString("base64") },
      { theme: "clean", accentColor: null, logo: Buffer.concat([png, Buffer.alloc(2048)]).toString("base64") },
    ]) assert.equal((await save(bad)).status, 400);
    assert.deepEqual(await design(), plain);
    assert.equal((await logo()).status, 404);

    const saved = await save({ theme: "homely", accentColor: "#AA3300", logo: png.toString("base64") });
    assert.equal(saved.status, 200);
    assert.deepEqual(await design(), saved.body);
    assert.equal(saved.body.accent_color, "#aa3300");
    const picture = await logo();
    assert.equal(picture.headers.get("content-type"), "image/png");
    assert.deepEqual(Buffer.from(await picture.arrayBuffer()), png);
    assert.deepEqual(await design("other"), plain);
    assert.equal((await logo("other")).status, 404);

    // בלי השדה logo הלוגו נשאר, ו-null מוחק אותו
    assert.equal((await save({ theme: "colorful", accentColor: null })).body.logo_version, saved.body.logo_version);
    assert.equal((await logo()).status, 200);
    assert.deepEqual((await save({ theme: "clean", accentColor: null, logo: null })).body, plain);
    assert.equal((await logo()).status, 404);
  });

  await t.test("תוקף כרטיס", async () => {
    const pay = (expiryDate) =>
      call("POST", "/api/validatePayment", { token: a, body: { creditCardNumber: "1234123412341234", cardOwnerId: "111111118", expiryDate } });
    assert.equal((await pay("12/99")).status, 200);
    for (const bad of ["00/99", "13/99", "01/20", "", undefined]) assert.equal((await pay(bad)).status, 400);
  });
});
