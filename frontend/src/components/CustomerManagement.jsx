import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import apiUrl from "../config.js";
import ConfirmDialog, { leaveQuestion } from "./ConfirmDialog";
import CustomerForm from "./CustomerForm";
import SidePanel from "./SidePanel";
import useNotice from "../hooks/useNotice";
import storeStorage from "../storeStorage";

const NO_FILTERS = { search: "", onlyManagers: false };
const PAGE = 25;

const authHeaders = () => ({
  headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
});
const errorText = (error, fallback) => error.response?.data?.message || fallback;
const fullName = (customer) => `${customer.first_name} ${customer.last_name}`;

// חיפוש לפי שם, מייל, טלפון או תעודת זהות. הטלפון מושווה בלי מקפים ורווחים
export function filterCustomers(customers, { search, onlyManagers }) {
  const text = search.trim().replace(/\s+/g, " ").toLowerCase();
  const digits = /^[\d\s-]+$/.test(text) ? text.replace(/\D/g, "") : "";
  const matches = (customer) =>
    fullName(customer).toLowerCase().includes(text)
    || (customer.email || "").toLowerCase().includes(text)
    || (digits !== "" && [customer.phone, customer.identity_number].some((value) => (value || "").replace(/\D/g, "").includes(digits)));
  return customers
    .filter((customer) => (!text || matches(customer)) && (!onlyManagers || customer.is_manager))
    .sort((a, b) => fullName(a).localeCompare(fullName(b), "he"));
}

// הלקוח הפתוח נמצא בכתובת: ?customer=12, או ?customer=new להוספה
const CustomerManagement = ({ isMainAdmin }) => {
  const [customers, setCustomers] = useState(null); // null = עוד לא נטען
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const [question, setQuestion] = useState(null); // השאלה שמוצגת לפני מחיקה, מינוי או יציאה בלי שמירה
  const [searchParams, setSearchParams] = useSearchParams();
  const [notice, notify] = useNotice();
  const isDirty = useRef(false);

  const fetchCustomers = useCallback(async () => {
    try {
      const response = await axios.get(`${apiUrl}/api/admin/customers`, authHeaders());
      setCustomers(response.data);
      setError("");
    } catch (err) {
      setError(errorText(err, "שגיאה בטעינת הלקוחות"));
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const changeFilters = (changes) => {
    setFilters((current) => ({ ...current, ...changes }));
    setShown(PAGE);
  };

  const openId = searchParams.get("customer");
  const isNew = openId === "new";
  const open = customers?.find((customer) => String(customer.customer_id) === openId);
  const closePanel = () => {
    isDirty.current = false;
    setSearchParams({}, { replace: true });
  };
  const askBeforeClose = () => (isDirty.current ? setQuestion(leaveQuestion(closePanel)) : closePanel());

  const finish = (text) => {
    closePanel();
    notify(text);
    fetchCustomers();
  };

  const saveCustomer = async (draft) => {
    try {
      if (open) await axios.put(`${apiUrl}/api/admin/customers/${open.customer_id}`, draft, authHeaders());
      else await axios.post(`${apiUrl}/api/admin/customers`, draft, authHeaders());
    } catch (err) {
      return errorText(err, "הלקוח לא נשמר. נסה שוב.");
    }
    return finish(open ? "פרטי הלקוח נשמרו" : "הלקוח נוסף");
  };

  const askDelete = (customer) => (run) => setQuestion({
    title: `למחוק את ${fullName(customer)}?`,
    text: "אי אפשר לשחזר לקוח שנמחק.",
    confirmLabel: "מחיקת הלקוח",
    onConfirm: () => run(async () => {
      try {
        await axios.delete(`${apiUrl}/api/admin/customers/${customer.customer_id}`, authHeaders());
      } catch (err) {
        return errorText(err, "הלקוח לא נמחק. נסה שוב.");
      }
      return finish("הלקוח נמחק");
    }),
  });

  // מוצג רק למנהל הראשי. החלון נשאר פתוח, ומה שהוקלד בו לא נמחק
  const askChangeManager = (customer) => () => setQuestion({
    title: customer.is_manager ? `לבטל את הרשאת המנהל של ${fullName(customer)}?` : `למנות את ${fullName(customer)} למנהל החנות?`,
    text: customer.is_manager ? "הכניסה לממשק הניהול תיחסם." : "מנהל רואה ומשנה את ההזמנות, המוצרים והלקוחות של החנות.",
    confirmLabel: customer.is_manager ? "ביטול ההרשאה" : "מינוי למנהל",
    isDanger: Boolean(customer.is_manager),
    onConfirm: async () => {
      try {
        const { data } = await axios.put(`${apiUrl}/api/admin/customers/${customer.customer_id}/manager`, { is_manager: !customer.is_manager }, authHeaders());
        notify(data.message);
      } catch (err) {
        notify(errorText(err, "ההרשאה לא עודכנה. נסה שוב."));
      }
      fetchCustomers();
    },
  });

  if (!customers) {
    return (
      <div className="screen">
        <h1>לקוחות</h1>
        {error
          ? <><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={fetchCustomers}>ניסיון נוסף</button></>
          : <div role="status" aria-label="הלקוחות נטענים">{[1, 2, 3, 4, 5].map((key) => <div className="task" key={key}><div className="skeleton-line" /></div>)}</div>}
      </div>
    );
  }

  const visible = filterCustomers(customers, filters);
  const beforeManagers = filterCustomers(customers, { ...filters, onlyManagers: false }); // המספרים שליד הכפתורים
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="screen">
      <div className="screen-head">
        <h1>לקוחות</h1>
        <button type="button" className="btn btn-main" onClick={() => setSearchParams({ customer: "new" })}>הוספת לקוח</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {customers.length === 0 ? <p>עדיין אין לקוחות. מי שנרשם לחנות יופיע כאן.</p> : (
        <>
          <div className="filters">
            <input
              type="search"
              className="text-input"
              aria-label="שם, טלפון, מייל או תעודת זהות"
              placeholder="שם, טלפון, מייל או תעודת זהות"
              value={filters.search}
              onChange={(event) => changeFilters({ search: event.target.value })}
            />
          </div>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={!filters.onlyManagers} onClick={() => changeFilters({ onlyManagers: false })}>הכול {beforeManagers.length}</button>
            <button type="button" className="chip" aria-pressed={filters.onlyManagers} onClick={() => changeFilters({ onlyManagers: true })}>
              מנהלים {beforeManagers.filter((customer) => customer.is_manager).length}
            </button>
            {hasFilters && <button type="button" className="link" onClick={() => changeFilters(NO_FILTERS)}>ניקוי הסינון</button>}
          </div>

          {visible.length === 0 ? <p>אין לקוחות שמתאימים לחיפוש.</p> : (
            <ul className="list">
              {visible.slice(0, shown).map((customer) => (
                <li key={customer.customer_id}>
                  <button type="button" className="list-row customer-row" aria-haspopup="dialog" onClick={() => setSearchParams({ customer: customer.customer_id })}>
                    <span className="avatar" aria-hidden="true">{customer.first_name.charAt(0)}{customer.last_name.charAt(0)}</span>
                    <span className="list-main">
                      <strong>{fullName(customer)}</strong>
                      <small><bdi>{customer.phone || customer.email || "בלי טלפון ומייל"}</bdi></small>
                    </span>
                    {Boolean(customer.is_manager) && <span className="tag tag-success">מנהל</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {visible.length > shown && <button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>הצגת עוד ({visible.length - shown})</button>}
        </>
      )}

      <SidePanel title={isNew ? "לקוח חדש" : open && fullName(open)} open={isNew || Boolean(open)} onClose={askBeforeClose}>
        {(isNew || open) && (
          <CustomerForm
            key={openId}
            customer={open}
            isDirtyRef={isDirty}
            onSave={saveCustomer}
            onDelete={open && askDelete(open)}
            onChangeManager={isMainAdmin && open ? askChangeManager(open) : undefined}
          />
        )}
      </SidePanel>
      <ConfirmDialog
        {...(question || { title: "", text: "", confirmLabel: "" })}
        open={question !== null}
        onClose={() => setQuestion(null)}
        onConfirm={() => { question.onConfirm(); setQuestion(null); }}
      />
      {notice}
    </div>
  );
};

export default CustomerManagement;
