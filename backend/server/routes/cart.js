// עגלת הקניות של הלקוח
const express = require("express");
const db = require("../config/database");
const { authenticateToken } = require("../middlewares/auth");
const { parseQuantity } = require("../utils/validation");

const router = express.Router();

// תשובה אחידה כשמבקשים יותר ממה שיש במלאי
const insufficientStock = (res, available) =>
  res.status(409).json({ valid: false, error: "Insufficient stock", code: "INSUFFICIENT_STOCK", available });

// הוספת מוצר לעגלה. אם הוא כבר בעגלה, הכמות מצטברת
router.post("/updateCart", authenticateToken, async (req, res) => {
  const userId = req.user.userId;
  const { product_id } = req.body;
  const quantity = parseQuantity(req.body.quantity);
  if (quantity === null) {
    return res.status(400).json({ valid: false, error: "Invalid quantity", code: "INVALID_QUANTITY" });
  }

  try {
    const [[product]] = await db.promise().query(
      `SELECT p.quantity_in_stock, COALESCE(ci.quantity, 0) AS in_cart
       FROM products p
       LEFT JOIN cartitems ci ON ci.product_id = p.product_id AND ci.customer_id = ?
       WHERE p.product_id = ? AND p.store_id = ?`,
      [userId, product_id, req.store.store_id]
    );
    if (!product) {
      return res.status(404).json({ valid: false, error: "Product not found", code: "OUT_OF_STOCK" });
    }
    if (product.in_cart + quantity > product.quantity_in_stock) {
      return insufficientStock(res, product.quantity_in_stock);
    }

    await db.promise().query(
      `INSERT INTO cartitems (store_id, customer_id, product_id, quantity) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity), updated_at = CURRENT_TIMESTAMP`,
      [req.store.store_id, userId, product_id, quantity]
    );
    return res.status(200).json({ valid: true });
  } catch (error) {
    console.error("Query Error:", error);
    return res.status(500).json({ valid: false, error: "Database error" });
  }
});

// מסלול להחזרת פרטי העגלה עבור המשתמש
router.get("/api/cart", authenticateToken, (req, res) => {
  try {
    const userId = req.user.userId;
    const getcartitemsQuery = `SELECT p.product_id, p.product_name, p.price, ci.quantity FROM cartitems ci JOIN products p ON ci.product_id = p.product_id WHERE ci.customer_id = ?`;
    db.query(getcartitemsQuery, [userId], (error, results) => {
      if (error) {
        console.error("Query Error:", error);
        return res.status(500).json({ valid: false, error: "Database error" });
      }
      res.status(200).json({ valid: true, cartItems: results });
    });
  } catch (queryError) {
    console.error("Query Error:", queryError);
    res.status(500).json({ valid: false, error: "Internal server error" });
  }
});

// עדכון כמות בתוך העגלה
router.put(`/api/updateCartItem`, authenticateToken, async (req, res) => {
  const { product_id } = req.body;
  const quantity = parseQuantity(req.body.quantity);
  if (quantity === null) {
    return res.status(400).json({ valid: false, error: "Invalid quantity", code: "INVALID_QUANTITY" });
  }

  try {
    const [[product]] = await db.promise().query("SELECT quantity_in_stock FROM products WHERE product_id = ? AND store_id = ?", [product_id, req.store.store_id]);
    if (!product) {
      return res.status(404).json({ valid: false, error: "Product not found", code: "OUT_OF_STOCK" });
    }
    if (quantity > product.quantity_in_stock) {
      return insufficientStock(res, product.quantity_in_stock);
    }
    await db.promise().query("UPDATE cartitems SET quantity = ? WHERE customer_id = ? AND product_id = ?", [
      quantity,
      req.user.userId,
      product_id,
    ]);
    return res.status(200).json({ valid: true });
  } catch (error) {
    console.error("Query Error:", error);
    return res.status(500).json({ valid: false, error: "Database error" });
  }
});

// מחיקת מוצר מתוך העגלה
router.delete(`/api/removeCartItem`, authenticateToken, (req, res) => {
  try {
    const userId = req.user.userId;
    const productId = req.query.productId;
    const query = `DELETE FROM cartitems WHERE customer_id = ? AND product_id = ?`;

    db.query(query, [userId, productId], (error, results) => {
      if (error) {
        console.error("Query Error:", error);
        return res.status(500).json({ valid: false, error: "Database error" });
      }
      res.status(200).json({ valid: true });
    });
  } catch (queryError) {
    console.error("Query Error:", queryError);
    res.status(500).json({ valid: false, error: "Internal server error" });
  }
});

router.delete("/api/clearCart", authenticateToken, async (req, res) => {
  const userId = req.user.userId;

  try {
    await db
      .promise()
      .query("DELETE FROM cartitems WHERE customer_id = ?", [userId]);
    res.status(200).json({ message: "Cart cleared successfully" });
  } catch (err) {
    console.error("Error clearing cart:", err);
    res.status(500).json({ message: "Failed to clear cart" });
  }
});

module.exports = router;
