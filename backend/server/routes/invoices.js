// החשבוניות הקודמות של הלקוח
const express = require("express");
const db = require("../config/database");
const { authenticateToken } = require("../middlewares/auth");

const router = express.Router();

// מסלול לשליפת החשבוניות של המשתמש
router.get("/api/invoices", authenticateToken, (req, res) => {
  const userId = req.user.userId; // מזהה המשתמש מהטוקן
  const query = `SELECT i.invoice_id, i.created_at, i.total_amount, i.payment_status FROM invoices i WHERE i.customer_id = ? ORDER BY i.created_at DESC`;

  db.query(query, [userId], (error, invoices) => {
    if (error) {
      console.error("Error fetching invoices:", error);
      return res.status(500).json({ error: "Database error" });
    }
    res.status(200).json({ invoices });
  });
});

// מסלול לשליפת פרטי חשבונית מסוימת
router.get("/api/invoice/:invoiceId/items", authenticateToken, (req, res) => {
  const { invoiceId } = req.params;
  const query = `
    SELECT p.product_name, ii.quantity, ii.unit_price
    FROM invoiceitems ii
    JOIN invoices i ON i.invoice_id = ii.invoice_id
    JOIN products p ON ii.product_id = p.product_id
    WHERE ii.invoice_id = ? AND i.customer_id = ?
  `;

  db.query(query, [invoiceId, req.user.userId], (error, items) => {
    if (error) {
      console.error("Error fetching invoice items:", error);
      return res.status(500).json({ error: "Database error" });
    }
    // חשבונית שלא קיימת וחשבונית של לקוח אחר מקבלות אותה תשובה
    if (items.length === 0) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    res.status(200).json({ items });
  });
});

module.exports = router;
