import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import apiUrl from "../config.js";
import SidePanel from "./SidePanel";
import storeStorage from "../storeStorage";
import { readInventoryFile } from "../inventoryFile";

const STATUSES = {
  new: { label: "חדש", tag: "tag tag-success" },
  update: { label: "עדכון", tag: "tag" },
  error: { label: "שגיאה", tag: "tag tag-danger" },
};
const FIELD_LABELS = {
  product_name: "שם",
  category: "קטגוריה",
  price: "מחיר",
  quantity_in_stock: "מלאי",
  recommended_quantity: "כמות מומלצת",
};
const describeChange = ({ field, from, to }) =>
  from === null ? `${FIELD_LABELS[field]}: ${to}` : `${FIELD_LABELS[field]}: מ-${from} ל-${to}`;

const send = (body) =>
  axios.post(`${apiUrl}/api/admin/products/import`, body, {
    headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
  });

// עדכון המלאי מקובץ, עם תצוגה מקדימה לפני השמירה
const InventoryImport = ({ open, onClose, onSaved }) => {
  const [mode, setMode] = useState("set");
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const fileInput = useRef(null);

  const reset = () => {
    setRows(null);
    setFileName("");
    setPlan(null);
    setError("");
  };

  useEffect(() => {
    if (!open) return;
    reset();
    setMode("set");
  }, [open]);

  const preview = async (nextRows, nextMode) => {
    setIsLoading(true);
    setPlan(null);
    setError("");
    try {
      setPlan((await send({ rows: nextRows, mode: nextMode })).data);
    } catch (err) {
      setError(err.response?.data?.message || "שגיאה בבדיקת הקובץ. נסה שוב.");
    } finally {
      setIsLoading(false);
    }
  };

  const chooseFile = async (event) => {
    const file = event.target.files[0];
    event.target.value = ""; // מאפשר לבחור שוב את אותו קובץ אחרי תיקון
    if (!file) return;
    reset();
    setFileName(file.name);
    try {
      const nextRows = await readInventoryFile(file);
      setRows(nextRows);
      await preview(nextRows, mode);
    } catch (err) {
      setError(err.message);
    }
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    if (rows) preview(rows, nextMode);
  };

  const save = async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await send({ rows, mode, planId: plan.planId });
      onSaved(response.data.message);
    } catch (err) {
      // המלאי השתנה מאז התצוגה: השרת מחזיר תצוגה חדשה לאישור
      if (err.response?.data?.plan) setPlan(err.response.data.plan);
      setError(err.response?.data?.message || "שגיאה בשמירה. נסה שוב.");
    } finally {
      setIsLoading(false);
    }
  };

  const changeCount = plan ? plan.counts.new + plan.counts.update : 0;

  return (
    <SidePanel title="עדכון מלאי מקובץ" open={open} onClose={onClose} isWide>
      <p className="panel-line">
        קובץ xlsx או csv עם העמודות "שם מוצר" או "מספר מוצר", ועוד לפחות אחת מהעמודות: כמות, מחיר, קטגוריה, כמות מומלצת.
        תא ריק לא משנה את הערך הקיים.
      </p>
      <fieldset className="choices" disabled={isLoading}>
        <legend>מה הכמות בקובץ?</legend>
        {[["set", "ספירת מלאי: מחליפה את המלאי הקיים"], ["add", "סחורה שהגיעה: מתווספת למלאי הקיים"]].map(([value, label]) => (
          <label className="choice" key={value}>
            <input type="radio" name="import-mode" value={value} checked={mode === value} onChange={() => changeMode(value)} />
            {label}
          </label>
        ))}
      </fieldset>

      <button type="button" className={plan ? "btn" : "btn btn-main"} disabled={isLoading} onClick={() => fileInput.current.click()}>
        {fileName ? "בחירת קובץ אחר" : "בחירת קובץ"}
      </button>
      <input ref={fileInput} type="file" accept=".xlsx,.csv" hidden aria-label="קובץ מלאי" onChange={chooseFile} />
      {fileName && <p className="panel-line file-name">{fileName}</p>}

      {isLoading && <div role="status" aria-label="הקובץ נבדק"><div className="skeleton-line" /><div className="skeleton-line short" /></div>}
      {error && <p className="error" role="alert">{error}</p>}

      {plan && (
        <>
          <h3>מה ישתנה</h3>
          <p className="panel-line">
            לעדכון: {plan.counts.update}, חדשים: {plan.counts.new}, בלי שינוי: {plan.counts.same}.
            {plan.counts.error > 0 && ` שורות עם שגיאה, שלא יישמרו: ${plan.counts.error}.`}
          </p>
          {plan.items.filter((item) => item.status !== "same").map((item) => (
            <div className="row" key={`${item.row}-${item.product_name}`}>
              <span>
                {item.product_name || "בלי שם"} <small>שורה {item.row}</small>
                <br />
                <small>{item.message || item.changes.map(describeChange).join(", ")}</small>
              </span>
              <span className={STATUSES[item.status].tag}>{STATUSES[item.status].label}</span>
            </div>
          ))}
          <div className="panel-actions sticky-actions">
            <button type="button" className="btn btn-main" onClick={save} disabled={isLoading || changeCount === 0}>
              {changeCount === 1 ? "שמירת שינוי אחד" : `שמירת ${changeCount} שינויים`}
            </button>
          </div>
        </>
      )}
    </SidePanel>
  );
};

export default InventoryImport;
