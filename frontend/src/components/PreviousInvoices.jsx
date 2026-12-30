import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiUrl from "../config.js";
import SiteHeader from "./SiteHeader";
import { formatPrice } from "../format";
import useTokenExpirationWatcher from "../hooks/useTokenExpirationWatcher";
import storeStorage from "../storeStorage";

const PreviousInvoices = () => {
  const [invoices, setInvoices] = useState(null); // null = עוד לא נטען
  const [openInvoice, setOpenInvoice] = useState(null); // ההזמנה הפתוחה: { id, items }
  const [error, setError] = useState("");
  const token = storeStorage.getItem("token");

  // קריאה ל-Hook
  useTokenExpirationWatcher();

  const load = useCallback(async (path) => {
    const response = await fetch(`${apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }, [token]);

  useEffect(() => {
    if (!token) return;
    load("/api/invoices")
      .then((data) => setInvoices(data.invoices))
      .catch((err) => {
        console.error("Error fetching invoices:", err);
        setError("שגיאה בטעינת ההזמנות");
      });
  }, [token, load]);

  const toggleInvoice = async (id) => {
    if (openInvoice?.id === id) {
      setOpenInvoice(null);
      return;
    }
    try {
      const { items } = await load(`/api/invoice/${id}/items`);
      setOpenInvoice({ id, items });
      setError("");
    } catch (err) {
      console.error("Error fetching invoice items:", err);
      setError("שגיאה בטעינת פרטי ההזמנה");
    }
  };

  return (
    <>
      <SiteHeader homeLink="/online">
        <Link className="link" to="/online">חזרה לחנות</Link>
      </SiteHeader>
      <main className="narrow">
        <h1 className="page-heading">ההזמנות שלי</h1>
        {error && <p className="error" role="alert">{error}</p>}
        {invoices?.length === 0 && <p>עדיין אין הזמנות.</p>}
        {invoices?.map(({ invoice_id: id, created_at: date, total_amount: total }) => {
          const isOpen = openInvoice?.id === id;
          return (
            <section className="order" key={id}>
              <div className="order-head">
                <div>
                  <strong>{formatPrice(total)}</strong>
                  <p>{new Date(date).toLocaleString("he-IL", { dateStyle: "long", timeStyle: "short" })}</p>
                </div>
                <button type="button" className="btn" aria-expanded={isOpen} onClick={() => toggleInvoice(id)}>
                  {isOpen ? "הסתרת הפרטים" : "הצגת הפרטים"}
                </button>
              </div>
              {isOpen && (
                <div className="order-items">
                  {openInvoice.items.map((item, index) => (
                    <div className="row" key={index}>
                      <span>{item.product_name}, {item.quantity} יח' ({formatPrice(item.unit_price)} ליחידה)</span>
                      <span>{formatPrice(item.unit_price * item.quantity)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </main>
    </>
  );
};

export default PreviousInvoices;
