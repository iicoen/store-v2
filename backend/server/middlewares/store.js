const db = require("../config/database");

// מזהה את החנות לפי הכתובת (/stores/:storeSlug) ושומר אותה ב-req.store.
// כל המסלולים של החנות עוברים כאן קודם, ומסננים לפי req.store.store_id
async function resolveStore(req, res, next) {
  try {
    const [[store]] = await db.promise().query(
      "SELECT store_id, slug, store_name, demo_notice, is_locked, access_code, theme, accent_color, logo_version FROM stores WHERE slug = ? AND is_active = 1",
      [req.params.storeSlug]
    );
    if (!store) return res.status(404).json({ message: "החנות לא נמצאה", code: "STORE_NOT_FOUND" });
    req.store = store;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { resolveStore };
