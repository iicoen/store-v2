import React, { useState } from "react";
import PanelField from "./PanelField";
import usePanelForm from "../hooks/usePanelForm";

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
  const { draft, field, message, isSaving, isDirty, run, submit } = usePanelForm(() => toDraft(product), findErrors, isDirtyRef);
  const [brokenImage, setBrokenImage] = useState("");
  const imageUrl = draft.image_url.trim();

  return (
    <form className="panel-form" onSubmit={submit((values) => onSave({ ...values, category_id: values.category_id || null }))} noValidate>
      <PanelField label="שם המוצר" {...field("product_name")} maxLength={100} />
      <div className="field-pair">
        <PanelField label="מחיר בש״ח" {...field("price")} type="number" min={0} step="0.01" inputMode="decimal" />
        <PanelField label="כמות במלאי" {...field("quantity_in_stock")} type="number" min={0} step={1} placeholder="0" />
      </div>
      <label className="field">
        קטגוריה
        <select className="text-input" name="category_id" value={draft.category_id} onChange={field("category_id").onChange}>
          <option value="">בלי קטגוריה</option>
          {categories.map((category) => <option key={category.category_id} value={category.category_id}>{category.category_name}</option>)}
        </select>
      </label>
      <label className="field">
        תיאור
        <textarea className="text-input" rows="3" name="description" value={draft.description} onChange={field("description").onChange} />
      </label>
      <PanelField label="קישור לתמונה" {...field("image_url")} type="url" dir="ltr" maxLength={255} placeholder="https://" />
      {/^https?:\/\//i.test(imageUrl) && (brokenImage === imageUrl
        ? <p className="panel-line">התמונה לא נטענת מהקישור הזה.</p>
        : <img className="panel-image" src={imageUrl} alt="תצוגה של התמונה" onError={() => setBrokenImage(imageUrl)} />)}
      <PanelField label="כמות מומלצת" {...field("recommended_quantity")} type="number" min={0} step={1} hint="כשיש פחות מזה, המוצר מסומן כמלאי נמוך." />

      {message && <p className="error" role="alert">{message}</p>}
      <div className="panel-actions">
        <button type="submit" className="btn btn-main" disabled={isSaving || !isDirty}>{product ? "שמירה" : "הוספת המוצר"}</button>
        {product && <button type="button" className="btn btn-danger" disabled={isSaving} onClick={() => onDelete(run)}>מחיקת המוצר</button>}
      </div>
    </form>
  );
};

export default ProductForm;
