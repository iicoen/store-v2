import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import apiUrl from "../config.js";
import storeStorage from "../storeStorage";
import { formatPrice } from "../format";

const SHOWN = 10; // כמה מוצרים במלאי נמוך מוצגים כאן. השאר במסך המוצרים

const Reports = () => {
  const [report, setReport] = useState(null); // null = עוד לא נטען
  const [error, setError] = useState("");

  const fetchReport = useCallback(async () => {
    setError("");
    try {
      const response = await axios.get(`${apiUrl}/api/admin/reports`, {
        headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
      });
      setReport(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "שגיאה בטעינת הדוחות");
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  if (!report) {
    return (
      <div className="screen">
        <h1>דוחות</h1>
        {error
          ? <><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={fetchReport}>ניסיון נוסף</button></>
          : <div role="status" aria-label="הדוחות נטענים">{[1, 2, 3, 4].map((key) => <div className="task" key={key}><div className="skeleton-line" /></div>)}</div>}
      </div>
    );
  }

  const { summary, topProducts, lowStock } = report;
  const mostSold = Math.max(...topProducts.map((product) => Number(product.units_sold)));

  return (
    <div className="screen">
      <h1>דוחות</h1>
      <dl className="stats">
        <div><dt>שולם</dt><dd>{formatPrice(summary.paid_total)}</dd></div>
        <div><dt>ממתין לתשלום</dt><dd>{formatPrice(summary.pending_total)}</dd></div>
        <div><dt>הזמנות פעילות</dt><dd>{summary.orders_count}</dd></div>
        <div><dt>הזמנות שבוטלו</dt><dd>{summary.canceled_count}</dd></div>
      </dl>
      <p className="list-summary">מאז פתיחת החנות. הזמנות שבוטלו לא נספרות במכירות.</p>

      <section className="report">
        <h2>המוצרים הנמכרים ביותר</h2>
        {topProducts.length === 0 ? <p>עדיין אין מכירות. אחרי ההזמנה הראשונה יופיעו כאן המוצרים המובילים.</p> : (
          <ol className="bars">
            {topProducts.map((product) => (
              <li key={product.product_id}>
                <span className="bar-text">
                  <strong>{product.product_name}</strong>
                  <span>{Number(product.units_sold) === 1 ? "יחידה אחת" : `${product.units_sold} יחידות`}, {formatPrice(product.sales_total)}</span>
                </span>
                {/* הפס רק ממחיש את המספר שכתוב לידו */}
                <span className="bar" aria-hidden="true" style={{ width: `${(product.units_sold / mostSold) * 100}%` }} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="report">
        <h2>מלאי נמוך</h2>
        {lowStock.length === 0 ? <p>לכל המוצרים יש מספיק מלאי.</p> : (
          <>
            {lowStock.slice(0, SHOWN).map((product) => (
              <div className="row" key={product.product_id}>
                <Link className="panel-link" to={`/adminPanel/products?product=${product.product_id}`}>{product.product_name}</Link>
                <span className={product.quantity_in_stock === 0 ? "tag tag-danger" : "tag tag-warning"}>
                  {product.quantity_in_stock === 0 ? "אזל" : `נשארו ${product.quantity_in_stock} מתוך ${product.recommended_quantity}`}
                </span>
              </div>
            ))}
            {lowStock.length > SHOWN && <Link className="link" to="/adminPanel/products">ועוד {lowStock.length - SHOWN} במסך המוצרים</Link>}
          </>
        )}
      </section>
    </div>
  );
};

export default Reports;
