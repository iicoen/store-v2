const db = require("../config/database");
const { normalizeEmail } = require("./normalizeEmail");

// מחזיר את פרטי המנהל, או null אם הלקוח לא מורשה לנהל את החנות.
// נבדק מול המסד בכל פעולה, ולכן ביטול הרשאה תופס מיד
async function findManager(storeId, customerId) {
  const [[customer]] = await db.promise().query(
    "SELECT customer_id, email, is_manager, email_verified_at, two_step_login FROM customers WHERE store_id = ? AND customer_id = ?",
    [storeId, customerId]
  );
  const email = normalizeEmail(customer?.email);
  if (!email) return null;

  const isMainAdmin = email === normalizeEmail(process.env.ADMIN_EMAIL);
  if (!isMainAdmin && !customer.is_manager) return null;
  return {
    customer_id: customer.customer_id,
    email,
    isMainAdmin,
    isVerified: customer.email_verified_at !== null,
    twoStepLogin: Boolean(customer.two_step_login),
  };
}

module.exports = { findManager };
