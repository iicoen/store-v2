import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Button, Snackbar } from "@mui/material";
import apiUrl from "../config.js";
import storeStorage from "../storeStorage";
import { formatPrice, formatWhen } from "../format";
import { sumOrders } from "./OrderManagement";

const SHOWN = 5; // כמה שורות מוצגות בכל רשימה. את השאר רואים במסך המלא

const authHeaders = () => ({ headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` } });
const errorText = (error) => error.response?.data?.message || "הפעולה לא הצליחה. נסה שוב.";

const titleOf = (count, isEmptyStore) => {
  if (count === 1) return "דבר אחד מחכה לך";
  if (count > 1) return `${count} דברים מחכים לך`;
  return isEmptyStore ? "החנות מוכנה למוצרים" : "הכול מטופל";
};

const StockRow = ({ product, onSaved }) => {
  const [quantity, setQuantity] = useState(null); // null = לא בעריכה
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { product_id, product_name, quantity_in_stock: stock, recommended_quantity: recommended } = product;

  const close = () => {
    setQuantity(null);
    setError("");
  };

  const save = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      // המלאי שהוצג נשלח גם הוא, כדי לא לדרוס מכירה שהתבצעה בינתיים
      await axios.patch(`${apiUrl}/api/admin/products/${product_id}`, { quantity_in_stock: quantity, expected_quantity: stock }, authHeaders());
      close();
      await onSaved(`המלאי של ${product_name} עודכן ל-${Number(quantity)}`);
    } catch (err) {
      setError(errorText(err));
      if (err.response?.status === 409) await onSaved();
    }
    setIsSaving(false);
  };

  return (
    <li className="task">
      <div className="task-text">
        <strong>{product_name}</strong>
        <span className={stock < 1 ? "tag tag-danger" : "tag tag-warning"}>{stock < 1 ? "אזל" : `נשארו ${stock} מתוך ${recommended}`}</span>
      </div>
      {quantity === null ? (
        <button type="button" className="btn" aria-label={`עדכון מלאי של ${product_name}`} onClick={() => setQuantity("")}>עדכון מלאי</button>
      ) : (
        <form className="task-form" onSubmit={save}>
          <input
            type="number"
            className="text-input"
            aria-label={`כמה יחידות של ${product_name} יש עכשיו`}
            placeholder="כמה יש עכשיו"
            min="0"
            step="1"
            required
            autoFocus
            value={quantity}
            onChange={(event) => { setQuantity(event.target.value); setError(""); }}
            onKeyDown={(event) => { if (event.key === "Escape") close(); }}
          />
          <button type="submit" className="btn" disabled={isSaving}>שמירה</button>
          <button type="button" className="link" onClick={close}>ביטול</button>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      )}
    </li>
  );
};

const TaskList = ({ title, items, moreLink, moreText, children }) =>
  items.length === 0 ? null : (
    <section className="tasks">
      <h2>{title}</h2>
      <ul>{items.slice(0, SHOWN).map(children)}</ul>
      {items.length > SHOWN && <Link className="link" to={moreLink}>{moreText(items.length - SHOWN)}</Link>}
    </section>
  );

// דף הפתיחה של הניהול: קודם מה שצריך לטפל בו, ואחר כך המספרים
const AdminToday = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null); // { text, undo }
  const [busyOrder, setBusyOrder] = useState(null);

  const load = useCallback(async () => {
    try {
      const [orders, reports, products] = await Promise.all([
        axios.get(`${apiUrl}/api/admin/orders`, authHeaders()),
        axios.get(`${apiUrl}/api/admin/reports`, authHeaders()),
        axios.get(`${apiUrl}/api/products`),
      ]);
      setData({ orders: orders.data, lowStock: reports.data.lowStock, isEmptyStore: products.data.length === 0 });
      setError("");
    } catch {
      setError("הנתונים לא נטענו.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const setStatus = async (order, status) => {
    setBusyOrder(order.invoice_id);
    try {
      await axios.put(`${apiUrl}/api/admin/orders/${order.invoice_id}/status`, { status }, authHeaders());
      setNotice(status === "Paid"
        ? { text: `הזמנה ${order.invoice_id} סומנה כשולמה`, undo: () => setStatus(order, "Pending") }
        : { text: `הזמנה ${order.invoice_id} חזרה להמתנה` });
    } catch (err) {
      setNotice({ text: errorText(err) });
    }
    await load();
    setBusyOrder(null);
  };

  const stockSaved = async (text) => {
    if (text) setNotice({ text });
    await load();
  };

  if (error && !data) {
    return <div className="today"><h1>היום</h1><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={load}>ניסיון נוסף</button></div>;
  }
  if (!data) {
    return (
      <div className="today" role="status" aria-label="הנתונים נטענים">
        {[1, 2, 3, 4].map((key) => <div className="task" key={key}><div className="task-text"><div className="skeleton-line" /><div className="skeleton-line short" /></div></div>)}
      </div>
    );
  }

  const pending = data.orders.filter((order) => order.payment_status === "Pending");
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - 6);
  const week = data.orders.filter((order) => order.payment_status !== "Canceled" && new Date(order.created_at) >= weekStart);

  return (
    <div className="today">
      <h1>{titleOf(pending.length + data.lowStock.length, data.isEmptyStore)}</h1>
      {error && <p className="error" role="alert">{error} מוצגים הנתונים הקודמים.</p>}

      {data.isEmptyStore && (
        <section className="today-empty">
          <p>עדיין אין מוצרים בחנות. אפשר להוסיף אחד אחד, או להעלות קובץ Excel.</p>
          <Link className="btn btn-main" to="/adminPanel/products">למסך המוצרים</Link>
        </section>
      )}

      <TaskList title="הזמנות שממתינות לתשלום" items={pending} moreLink="/adminPanel/orders" moreText={(count) => `ועוד ${count} במסך ההזמנות`}>
        {(order) => (
          <li className="task" key={order.invoice_id}>
            <div className="task-text">
              <strong>{[order.first_name, order.last_name].filter(Boolean).join(" ") || "לקוח שנמחק"}</strong>
              <span title={new Date(order.created_at).toLocaleString("he-IL")}>הזמנה {order.invoice_id}, {formatWhen(order.created_at)}</span>
            </div>
            <span className="task-price">{formatPrice(order.total_amount)}</span>
            <button type="button" className="btn" disabled={busyOrder !== null} aria-label={`סימון הזמנה ${order.invoice_id} כשולמה`} onClick={() => setStatus(order, "Paid")}>סימון כשולמה</button>
          </li>
        )}
      </TaskList>

      <TaskList title="מלאי שעומד להיגמר" items={data.lowStock} moreLink="/adminPanel/products" moreText={(count) => `ועוד ${count} במסך המוצרים`}>
        {(product) => <StockRow key={product.product_id} product={product} onSaved={stockSaved} />}
      </TaskList>

      {!data.isEmptyStore && (
        <p className="today-week">
          ב-7 הימים האחרונים: {week.length === 0 ? "אין הזמנות" : `${week.length === 1 ? "הזמנה אחת" : `${week.length} הזמנות`}, ${formatPrice(sumOrders(week))}`}
          {" "}<Link className="link" to="/adminPanel/reports">לדוחות</Link>
        </p>
      )}

      <Snackbar
        open={notice !== null}
        autoHideDuration={6000}
        onClose={(event, reason) => { if (reason !== "clickaway") setNotice(null); }}
        message={notice?.text}
        action={notice?.undo && <Button size="small" sx={{ color: "inherit", textDecoration: "underline" }} onClick={notice.undo}>ביטול</Button>}
        className="admin-notice"
        dir="rtl"
      />
    </div>
  );
};

export default AdminToday;
