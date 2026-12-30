import React from "react";
import PanelField from "./PanelField";
import usePanelForm from "../hooks/usePanelForm";

const FIELDS = ["first_name", "last_name", "phone", "email", "identity_number", "address", "shipping_address"];
const toDraft = (customer) => Object.fromEntries(FIELDS.map((key) => [key, String(customer?.[key] ?? "")]));

export function findErrors(draft) {
  const errors = {};
  if (!draft.first_name.trim()) errors.first_name = "חסר שם פרטי";
  if (!draft.last_name.trim()) errors.last_name = "חסר שם משפחה";
  if (draft.email.trim() && !/^\S+@\S+\.\S+$/.test(draft.email.trim())) errors.email = "כתובת המייל אינה תקינה";
  return errors;
}

// customer: הלקוח לעריכה, או undefined ללקוח חדש. onChangeManager קיימת רק למנהל הראשי
const CustomerForm = ({ customer, isDirtyRef, onSave, onDelete, onChangeManager }) => {
  const { draft, field, message, isSaving, isDirty, run, submit } = usePanelForm(() => toDraft(customer), findErrors, isDirtyRef);
  const isEmailChanged = customer?.email && draft.email.trim() !== customer.email;

  return (
    <form className="panel-form" onSubmit={submit(onSave)} noValidate>
      {customer && (
        <p className="panel-line">
          {Boolean(customer.is_manager) && <span className="tag tag-success">מנהל החנות</span>}
          {customer.created_at && <span>רשום מ-{new Date(customer.created_at).toLocaleDateString("he-IL")}</span>}
        </p>
      )}
      <div className="field-pair">
        <PanelField label="שם פרטי" {...field("first_name")} maxLength={50} />
        <PanelField label="שם משפחה" {...field("last_name")} maxLength={50} />
      </div>
      <PanelField label="טלפון" {...field("phone")} type="tel" dir="ltr" maxLength={15} />
      <PanelField
        label="מייל"
        {...field("email")}
        type="email"
        dir="ltr"
        maxLength={100}
        hint={isEmailChanged && "אחרי החלפת מייל, מנהל יצטרך לאמת אותו לפני כניסה לניהול."}
      />
      <PanelField label="תעודת זהות" {...field("identity_number")} inputMode="numeric" dir="ltr" maxLength={20} />
      <PanelField label="כתובת" {...field("address")} maxLength={100} />
      <PanelField label="כתובת למשלוח" {...field("shipping_address")} maxLength={100} hint="אם ריק, המשלוח נשלח לכתובת הרגילה." />

      {message && <p className="error" role="alert">{message}</p>}
      <div className="panel-actions">
        <button type="submit" className="btn btn-main" disabled={isSaving || !isDirty}>{customer ? "שמירה" : "הוספת הלקוח"}</button>
        {customer && onChangeManager && (
          <button type="button" className="btn" disabled={isSaving} onClick={onChangeManager}>
            {customer.is_manager ? "ביטול הרשאת מנהל" : "מינוי למנהל החנות"}
          </button>
        )}
        {customer && <button type="button" className="btn btn-danger" disabled={isSaving} onClick={() => onDelete(run)}>מחיקת הלקוח</button>}
      </div>
    </form>
  );
};

export default CustomerForm;
