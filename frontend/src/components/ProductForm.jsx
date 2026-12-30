import React, { useEffect, useState } from "react";

const EMPTY = { product_name: "", price: "", quantity_in_stock: "", recommended_quantity: "10", category_id: "", description: "", image_url: "" };
const toDraft = (product) =>
  Object.fromEntries(Object.keys(EMPTY).map((key) => [key, product ? String(product[key] ?? "") : EMPTY[key]]));

const isCount = (value) => /^\d*$/.test(value.trim());

// אותם כללים שהשרת בודק, כדי שהשגיאה תופיע ליד השדה
export function findErrors(draft) {
  const errors = {};
  if (!draft.product_name.trim()) errors.product_name = "חסר שם מוצר";
  if (draft.price.trim() === "" || !(Number(draft.price) >= 0)) errors.price = "צריך מחיר, 0 או יותר";
  if (!isCount(draft.quantity_in_stock)) errors.quantity_in_stock = "צריך מספר שלם, 0 או יותר";
  if (!isCount(draft.recommended_quantity)) errors.recommended_quantity = "צריך מספר שלם, 0 או יותר";
  if (draft.image_url.trim() && !/^https?:\/\//i.test(draft.image_url.trim())) errors.image_url = "הקישור צריך להתחיל ב-http או https";
  return errors;
}

// product: המוצר לעריכה, או undefined למוצר חדש. onSave ו-onDelete מחזירות הודעת שגיאה, או כלום אם הצליחו
const ProductForm = ({ product, categories, isDirtyRef, onSave, onDelete }) => {
  const [initial] = useState(() => toDraft(product));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [brokenImage, setBrokenImage] = useState("");

  const isDirty = Object.keys(EMPTY).some((key) => draft[key] !== initial[key]);
  useEffect(() => {
    isDirtyRef.current = isDirty;
    if (!isDirty) return undefined;
    const warn = (event) => event.preventDefault(); // רענון או סגירה של הדף
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, isDirtyRef]);

  const change = (key) => (event) => {
    setDraft({ ...draft, [key]: event.target.value });
    setErrors({ ...errors, [key]: undefined });
  };

  const run = async (action) => {
    setIsSaving(true);
    setMessage("");
    const error = await action();
    if (!error) return; // החלון נסגר
    setMessage(error);
    setIsSaving(false);
  };

  const submit = (event) => {
    event.preventDefault();
    const found = findErrors(draft);
    setErrors(found);
    const [firstError] = Object.keys(found);
    if (firstError) return event.target.elements[firstError].focus();
    return run(() => onSave({ ...draft, category_id: draft.category_id || null }));
  };

  const field = (key, label, { hint, ...props } = {}) => (
    <label className="field">
      {label}
      <input
        className="text-input"
        name={key}
        value={draft[key]}
        onChange={change(key)}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `${key}-error` : undefined}
        {...props}
      />
      {errors[key] ? <span className="error" id={`${key}-error`}>{errors[key]}</span> : hint && <small>{hint}</small>}
    </label>
  );
  const imageUrl = draft.image_url.trim();

  return (
    <form className="panel-form" onSubmit={submit} noValidate>
      {field("product_name", "שם המוצר", { maxLength: 100 })}
      <div className="field-pair">
        {field("price", "מחיר בש״ח", { type: "number", min: 0, step: "0.01", inputMode: "decimal" })}
        {field("quantity_in_stock", "כמות במלאי", { type: "number", min: 0, step: 1, placeholder: "0" })}
      </div>
      <label className="field">
        קטגוריה
        <select className="text-input" name="category_id" value={draft.category_id} onChange={change("category_id")}>
          <option value="">בלי קטגוריה</option>
          {categories.map((category) => <option key={category.category_id} value={category.category_id}>{category.category_name}</option>)}
        </select>
      </label>
      <label className="field">
        תיאור
        <textarea className="text-input" name="description" rows="3" value={draft.description} onChange={change("description")} />
      </label>
      {field("image_url", "קישור לתמונה", { type: "url", dir: "ltr", maxLength: 255, placeholder: "https://" })}
      {/^https?:\/\//i.test(imageUrl) && (brokenImage === imageUrl
        ? <p className="panel-line">התמונה לא נטענת מהקישור הזה.</p>
        : <img className="panel-image" src={imageUrl} alt="תצוגה של התמונה" onError={() => setBrokenImage(imageUrl)} />)}
      {field("recommended_quantity", "כמות מומלצת", { type: "number", min: 0, step: 1, hint: "כשיש פחות מזה, המוצר מסומן כמלאי נמוך." })}

      {message && <p className="error" role="alert">{message}</p>}
      <div className="panel-actions">
        <button type="submit" className="btn btn-main" disabled={isSaving || !isDirty}>{product ? "שמירה" : "הוספת המוצר"}</button>
        {product && <button type="button" className="btn btn-danger" disabled={isSaving} onClick={() => onDelete(run)}>מחיקת המוצר</button>}
      </div>
    </form>
  );
};

export default ProductForm;
