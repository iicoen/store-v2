import React, { Fragment, useState, useEffect, useCallback } from "react";
import axios from "axios";
import apiUrl from "../config.js";
import {
  Box, Button, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography,
} from "@mui/material";
import storeStorage from "../storeStorage";

const statusLabels = {
  Pending: "ממתינה לתשלום",
  Paid: "שולמה",
  Canceled: "בוטלה",
};
const NO_FILTERS = { search: "", status: "", from: "", to: "" };

const authHeaders = () => ({
  headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
});

// התאריך לפי השעון של המנהל, בפורמט של שדה תאריך: 2026-12-30
export function toDateInput(value) {
  const date = new Date(value);
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// חיפוש לפי שם, מייל, טלפון או מספר הזמנה. שני התאריכים כלולים בטווח
export function filterOrders(orders, { search, status, from, to }) {
  const text = search.trim().replace(/\s+/g, " ").toLowerCase();
  const number = text.replace(/[#\s-]/g, "");
  const isNumber = /^\d+$/.test(number);
  return orders.filter((order) => {
    const date = toDateInput(order.created_at);
    if ((status && order.payment_status !== status) || (from && date < from) || (to && date > to)) return false;
    if (!text) return true;
    const details = [order.first_name, order.last_name, order.email].filter(Boolean).join(" ").toLowerCase();
    if (details.includes(text)) return true;
    // פחות מ-3 ספרות מתאימות כמעט לכל טלפון, ולכן מחפשים אותן רק במספר ההזמנה
    return isNumber && (String(order.invoice_id) === number ||
      (number.length >= 3 && String(order.phone || "").replace(/\D/g, "").includes(number)));
  });
}

// סכום ההזמנות שלא בוטלו. החישוב באגורות מונע שגיאות עיגול
export const sumOrders = (orders) =>
  orders
    .filter((order) => order.payment_status !== "Canceled")
    .reduce((sum, order) => sum + Math.round(Number(order.total_amount) * 100), 0) / 100;

const OrderDetails = ({ order, items }) => (
  <Box sx={{ padding: "10px", backgroundColor: "#f5f5f5", borderRadius: "5px" }}>
    {items.map((item) => (
      <Typography key={item.item_id}>
        {item.product_name} - {item.quantity} יחידות, ₪{item.unit_price} ליחידה
      </Typography>
    ))}
    <Typography sx={{ marginTop: 1 }}>טלפון: {order.phone || "לא נמסר"}</Typography>
    <Typography>מייל: {order.email || "לא נמסר"}</Typography>
    <Typography>כתובת למשלוח: {order.shipping_address || order.address || "לא נמסרה"}</Typography>
  </Box>
);

const OrderManagement = () => {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [openOrder, setOpenOrder] = useState(null); // ההזמנה הפתוחה: { id, items }
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const fetchOrders = useCallback(async () => {
    try {
      const response = await axios.get(`${apiUrl}/api/admin/orders`, authHeaders());
      setOrders(response.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "שגיאה בטעינת ההזמנות");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const changeFilters = (changes) => {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(0);
  };

  const showLastDays = (days) => {
    const start = new Date();
    start.setDate(start.getDate() - (days - 1));
    changeFilters({ from: toDateInput(start), to: toDateInput(new Date()) });
  };

  const toggleItems = async (orderId) => {
    if (openOrder?.id === orderId) {
      setOpenOrder(null);
      return;
    }
    try {
      const response = await axios.get(`${apiUrl}/api/admin/orders/${orderId}/items`, authHeaders());
      setOpenOrder({ id: orderId, items: response.data });
    } catch (err) {
      alert(err.response?.data?.message || "שגיאה בטעינת פריטי ההזמנה");
    }
  };

  const updateStatus = async (orderId, status) => {
    if (status === "Canceled" && !window.confirm("לבטל את ההזמנה? הפריטים יחזרו למלאי ואי אפשר לשחזר את ההזמנה.")) {
      return;
    }
    try {
      await axios.put(`${apiUrl}/api/admin/orders/${orderId}/status`, { status }, authHeaders());
    } catch (err) {
      alert(err.response?.data?.message || "שגיאה בעדכון ההזמנה");
    }
    fetchOrders();
  };

  const visible = filterOrders(orders, filters);
  // שינוי סטטוס יכול להוציא הזמנה מהסינון ולהשאיר פחות עמודים
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / rowsPerPage) - 1));
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div style={{ padding: "10px", fontSize: "0.9rem" }}>
      <Typography variant="h5" gutterBottom>
        ניהול הזמנות
      </Typography>

      {isLoading && <Typography>טוען נתונים...</Typography>}
      {error && <Typography color="error">{error}</Typography>}
      {!isLoading && !error && orders.length === 0 && <Typography>עדיין אין הזמנות.</Typography>}

      {orders.length > 0 && (
        <>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, marginY: 2 }}>
            <TextField
              size="small"
              label="לקוח, טלפון או מספר הזמנה"
              value={filters.search}
              onChange={(event) => changeFilters({ search: event.target.value })}
              sx={{ minWidth: 230 }}
            />
            <TextField
              select
              size="small"
              label="סטטוס"
              value={filters.status}
              onChange={(event) => changeFilters({ status: event.target.value })}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="">כל הסטטוסים</MenuItem>
              {Object.entries(statusLabels).map(([value, label]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>
            {[["from", "מתאריך"], ["to", "עד תאריך"]].map(([key, label]) => (
              <TextField
                key={key}
                size="small"
                type="date"
                label={label}
                value={filters[key]}
                onChange={(event) => changeFilters({ [key]: event.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            ))}
            <Button size="small" onClick={() => showLastDays(1)}>היום</Button>
            <Button size="small" onClick={() => showLastDays(7)}>7 ימים</Button>
            <Button size="small" onClick={() => showLastDays(30)}>30 יום</Button>
            {hasFilters && <Button size="small" color="secondary" onClick={() => changeFilters(NO_FILTERS)}>ניקוי הסינון</Button>}
          </Box>

          <Typography>
            {visible.length} הזמנות, סה"כ ₪{sumOrders(visible).toFixed(2)} (בלי הזמנות שבוטלו)
          </Typography>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {["הזמנה", "תאריך", "לקוח", "סכום", "סטטוס", ""].map((title) => (
                    <TableCell key={title} sx={{ textAlign: "start" }}>{title}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {visible.slice(currentPage * rowsPerPage, (currentPage + 1) * rowsPerPage).map((order) => {
                  const isOpen = openOrder?.id === order.invoice_id;
                  return (
                    <Fragment key={order.invoice_id}>
                      <TableRow hover>
                        <TableCell sx={{ textAlign: "start" }}>{order.invoice_id}</TableCell>
                        <TableCell sx={{ textAlign: "start" }}>
                          {new Date(order.created_at).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}
                        </TableCell>
                        <TableCell sx={{ textAlign: "start" }}>{order.first_name} {order.last_name}</TableCell>
                        <TableCell sx={{ textAlign: "start" }}>₪{order.total_amount}</TableCell>
                        <TableCell sx={{ textAlign: "start" }}>{statusLabels[order.payment_status] || order.payment_status}</TableCell>
                        <TableCell sx={{ textAlign: "end", whiteSpace: "nowrap" }}>
                          <Button size="small" onClick={() => toggleItems(order.invoice_id)} aria-expanded={isOpen}>
                            {isOpen ? "הסתר פרטים" : "פרטים"}
                          </Button>
                          {order.payment_status === "Pending" && (
                            <Button size="small" onClick={() => updateStatus(order.invoice_id, "Paid")}>סמן כשולמה</Button>
                          )}
                          {order.payment_status !== "Canceled" && (
                            <Button size="small" color="error" onClick={() => updateStatus(order.invoice_id, "Canceled")}>
                              בטל הזמנה
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                      {isOpen && (
                        <TableRow>
                          <TableCell colSpan={6} sx={{ textAlign: "start" }}>
                            <OrderDetails order={order} items={openOrder.items} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          {visible.length === 0 && <Typography sx={{ padding: 2 }}>לא נמצאו הזמנות שמתאימות לסינון.</Typography>}
          <TablePagination
            component="div"
            count={visible.length}
            page={currentPage}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={[25, 50, 100]}
            onPageChange={(event, nextPage) => setPage(nextPage)}
            onRowsPerPageChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(0); }}
            labelRowsPerPage="הזמנות בעמוד:"
            labelDisplayedRows={({ from, to, count }) => `${from} עד ${to} מתוך ${count}`}
            getItemAriaLabel={(type) => (type === "next" ? "לעמוד הבא" : "לעמוד הקודם")}
          />
        </>
      )}
    </div>
  );
};

export default OrderManagement;
