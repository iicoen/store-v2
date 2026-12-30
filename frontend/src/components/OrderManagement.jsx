import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import apiUrl from "../config.js";
import ConfirmDialog from "./ConfirmDialog";
import SidePanel from "./SidePanel";
import useNotice from "../hooks/useNotice";
import storeStorage from "../storeStorage";
import { formatPrice, formatWhen } from "../format";

const STATUSES = {
  Pending: { label: "ממתינה לתשלום", many: "ממתינות", tag: "tag tag-warning" },
  Paid: { label: "שולמה", many: "שולמו", tag: "tag tag-success" },
  Canceled: { label: "בוטלה", many: "בוטלו", tag: "tag" },
};
const PERIODS = [["all", "כל הזמן"], ["1", "היום"], ["7", "7 ימים"], ["30", "30 יום"], ["custom", "תאריכים אחרים"]];
const NO_FILTERS = { search: "", status: "", from: "", to: "" };
const PAGE = 25;

const authHeaders = () => ({
  headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
});
const errorText = (error, fallback) => error.response?.data?.message || fallback;

export const customerName = (order) => [order.first_name, order.last_name].filter(Boolean).join(" ") || "לקוח שנמחק";
const fullDate = (value) => new Date(value).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" });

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

const Status = ({ status }) => <span className={STATUSES[status]?.tag || "tag"}>{STATUSES[status]?.label || status}</span>;

const OrderDetails = ({ order, isBusy, onPaid, onPending, onCancel }) => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const id = order.invoice_id;

  useEffect(() => {
    let isCurrent = true; // תשובה של הזמנה קודמת לא תוצג כאן
    setItems(null);
    setError("");
    axios.get(`${apiUrl}/api/admin/orders/${id}/items`, authHeaders())
      .then(({ data }) => isCurrent && setItems(data))
      .catch((err) => isCurrent && setError(errorText(err, "שגיאה בטעינת פריטי ההזמנה")));
    return () => { isCurrent = false; };
  }, [id]);

  return (
    <>
      <p className="panel-line"><Status status={order.payment_status} /> <span>{fullDate(order.created_at)}</span></p>

      <h3>פריטים</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {!items && !error && <div role="status" aria-label="הפריטים נטענים"><div className="skeleton-line" /><div className="skeleton-line short" /></div>}
      {items?.map((item) => (
        <div className="row" key={item.item_id}>
          <span>{item.product_name}{item.quantity > 1 && <small> {item.quantity} × {formatPrice(item.unit_price)}</small>}</span>
          <span>{formatPrice(item.quantity * item.unit_price)}</span>
        </div>
      ))}
      <div className="row row-total"><span>סה"כ</span><span>{formatPrice(order.total_amount)}</span></div>

      <h3>לקוח</h3>
      <dl className="panel-details">
        <dt>שם</dt><dd>{customerName(order)}</dd>
        <dt>טלפון</dt><dd>{order.phone ? <a dir="ltr" href={`tel:${order.phone.replace(/[^\d+]/g, "")}`}>{order.phone}</a> : "לא נמסר"}</dd>
        <dt>מייל</dt><dd>{order.email ? <a dir="ltr" href={`mailto:${order.email}`}>{order.email}</a> : "לא נמסר"}</dd>
        <dt>כתובת למשלוח</dt><dd>{order.shipping_address || order.address || "לא נמסרה"}</dd>
      </dl>

      {order.payment_status !== "Canceled" && (
        <div className="panel-actions">
          {order.payment_status === "Pending" && <button type="button" className="btn btn-main" disabled={isBusy} onClick={onPaid}>סימון כשולמה</button>}
          {order.payment_status === "Paid" && <button type="button" className="btn" disabled={isBusy} onClick={onPending}>החזרה להמתנה לתשלום</button>}
          <button type="button" className="btn btn-danger" disabled={isBusy} onClick={onCancel}>ביטול ההזמנה</button>
        </div>
      )}
    </>
  );
};

// ההזמנה הפתוחה נמצאת בכתובת (?order=12), ולכן אפשר להגיע אליה ישר מדף הפתיחה
const OrderManagement = () => {
  const [orders, setOrders] = useState(null); // null = עוד לא נטען
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [period, setPeriod] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const [isBusy, setIsBusy] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [notice, notify] = useNotice();

  const fetchOrders = useCallback(async () => {
    try {
      const response = await axios.get(`${apiUrl}/api/admin/orders`, authHeaders());
      setOrders(response.data);
      setError("");
    } catch (err) {
      setError(errorText(err, "שגיאה בטעינת ההזמנות"));
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const changeFilters = (changes) => {
    setFilters((current) => ({ ...current, ...changes }));
    setShown(PAGE);
  };

  const changePeriod = (value) => {
    setPeriod(value);
    if (value === "custom") return; // נשארים התאריכים שמוצגים, והמנהל משנה אותם
    if (value === "all") return changeFilters({ from: "", to: "" });
    const start = new Date();
    start.setDate(start.getDate() - (Number(value) - 1));
    changeFilters({ from: toDateInput(start), to: toDateInput(new Date()) });
  };

  const clearFilters = () => {
    setPeriod("all");
    changeFilters(NO_FILTERS);
  };

  const updateStatus = async (id, status) => {
    setIsBusy(true);
    try {
      await axios.put(`${apiUrl}/api/admin/orders/${id}/status`, { status }, authHeaders());
      if (status === "Paid") notify(`הזמנה ${id} סומנה כשולמה`, () => updateStatus(id, "Pending"));
      else notify(status === "Canceled" ? `הזמנה ${id} בוטלה, והפריטים חזרו למלאי` : `הזמנה ${id} חזרה להמתנה`);
    } catch (err) {
      notify(errorText(err, "ההזמנה לא עודכנה. נסה שוב."));
    }
    await fetchOrders();
    setIsBusy(false);
  };

  if (!orders) {
    return (
      <div className="screen">
        <h1>הזמנות</h1>
        {error
          ? <><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={fetchOrders}>ניסיון נוסף</button></>
          : <div role="status" aria-label="ההזמנות נטענות">{[1, 2, 3, 4, 5].map((key) => <div className="task" key={key}><div className="skeleton-line" /></div>)}</div>}
      </div>
    );
  }
  if (orders.length === 0) {
    return <div className="screen"><h1>הזמנות</h1><p>עדיין אין הזמנות. הזמנה חדשה תופיע כאן ובדף "היום".</p></div>;
  }

  const visible = filterOrders(orders, filters);
  const beforeStatus = filterOrders(orders, { ...filters, status: "" }); // המספרים שליד הסטטוסים
  const hasFilters = Object.values(filters).some(Boolean);
  const open = orders.find((order) => String(order.invoice_id) === searchParams.get("order"));
  const close = () => setSearchParams({}, { replace: true });

  return (
    <div className="screen">
      <h1>הזמנות</h1>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="filters">
        <input
          type="search"
          className="text-input"
          aria-label="לקוח, טלפון או מספר הזמנה"
          placeholder="לקוח, טלפון או מספר הזמנה"
          value={filters.search}
          onChange={(event) => changeFilters({ search: event.target.value })}
        />
        <select className="text-input" aria-label="תקופה" value={period} onChange={(event) => changePeriod(event.target.value)}>
          {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {period === "custom" && [["from", "מתאריך"], ["to", "עד תאריך"]].map(([key, label]) => (
          <label className="filter-date" key={key}>
            {label}
            <input type="date" className="text-input" value={filters[key]} onChange={(event) => changeFilters({ [key]: event.target.value })} />
          </label>
        ))}
      </div>
      <div className="chips">
        {[["", "הכול"], ...Object.entries(STATUSES).map(([value, { many }]) => [value, many])].map(([value, label]) => (
          <button type="button" className="chip" key={value} aria-pressed={filters.status === value} onClick={() => changeFilters({ status: value })}>
            {label} {beforeStatus.filter((order) => !value || order.payment_status === value).length}
          </button>
        ))}
      </div>

      <p className="list-summary">
        {visible.length === 1 ? "הזמנה אחת" : `${visible.length} הזמנות`}, {formatPrice(sumOrders(visible))}
        {filters.status !== "Canceled" && visible.some((order) => order.payment_status === "Canceled") && " בלי אלה שבוטלו"}
        {hasFilters && <button type="button" className="link" onClick={clearFilters}>ניקוי הסינון</button>}
      </p>

      {visible.length === 0 ? <p>אין הזמנות שמתאימות לסינון.</p> : (
        <ul className="list">
          {visible.slice(0, shown).map((order) => (
            <li key={order.invoice_id}>
              <button type="button" className="list-row" aria-haspopup="dialog" onClick={() => setSearchParams({ order: order.invoice_id })}>
                <span className="list-main">
                  <strong>{customerName(order)}</strong>
                  <small title={fullDate(order.created_at)}>הזמנה {order.invoice_id}, {formatWhen(order.created_at)}</small>
                </span>
                <Status status={order.payment_status} />
                <span className="list-price">{formatPrice(order.total_amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {visible.length > shown && <button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>הצגת עוד ({visible.length - shown})</button>}

      <SidePanel title={open && `הזמנה ${open.invoice_id}`} open={Boolean(open)} onClose={close}>
        {open && <OrderDetails order={open} isBusy={isBusy} onPaid={() => updateStatus(open.invoice_id, "Paid")} onPending={() => updateStatus(open.invoice_id, "Pending")} onCancel={() => setIsCanceling(true)} />}
      </SidePanel>
      <ConfirmDialog
        open={isCanceling && Boolean(open)}
        title={open ? `לבטל את הזמנה ${open.invoice_id}?` : ""}
        text="הפריטים יחזרו למלאי. אי אפשר לשחזר הזמנה שבוטלה."
        confirmLabel="ביטול ההזמנה"
        onClose={() => setIsCanceling(false)}
        onConfirm={() => { setIsCanceling(false); updateStatus(open.invoice_id, "Canceled"); }}
      />
      {notice}
    </div>
  );
};

export default OrderManagement;
