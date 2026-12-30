// מוצרים וקטגוריות שמוצגים בחנות
const express = require("express");
const db = require("../config/database");

const router = express.Router();

//שאיבת כל המוצרים לכאורה אין תור בהרשאה
//אם יש צורך בהרשאה לחשוב אם יש הבדל בין מנהל ללקוח
router.get("/api/products", (req, res) => {
  db.query("SELECT * FROM products WHERE store_id = ?", [req.store.store_id], (error, results) => {
    if (error) {
      console.error("Query Error:", error);
      res.status(500).json({ error: "Database error" });
    } else {
      res.json(results);
    }
  });
});

// שליפת כל הקטגוריות
router.get("/api/categories", async (req, res) => {
  try {
    const [categories] = await db.promise().query("SELECT * FROM categories WHERE store_id = ?", [req.store.store_id]);
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: "שגיאה בשליפת קטגוריות" });
  }
});

module.exports = router;
