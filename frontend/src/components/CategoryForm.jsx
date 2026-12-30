import React from "react";
import { Link } from "react-router-dom";
import PanelField from "./PanelField";
import usePanelForm from "../hooks/usePanelForm";

const findErrors = (draft) => (draft.category_name.trim() ? {} : { category_name: "חסר שם קטגוריה" });

// category: הקטגוריה לעריכה, או undefined לחדשה. products: המוצרים שבתוכה
const CategoryForm = ({ category, products, isDirtyRef, onSave, onDelete }) => {
  const { field, message, isSaving, isDirty, run, submit } = usePanelForm(
    () => ({ category_name: category?.category_name ?? "" }), findErrors, isDirtyRef
  );

  return (
    <form className="panel-form" onSubmit={submit(onSave)} noValidate>
      <PanelField label="שם הקטגוריה" {...field("category_name")} maxLength={50} />
      {message && <p className="error" role="alert">{message}</p>}
      <div className="panel-actions">
        <button type="submit" className="btn btn-main" disabled={isSaving || !isDirty}>{category ? "שמירה" : "הוספת הקטגוריה"}</button>
        {category && <button type="button" className="btn btn-danger" disabled={isSaving} onClick={() => onDelete(run)}>מחיקת הקטגוריה</button>}
      </div>

      {category && (
        <>
          <h3>מוצרים בקטגוריה</h3>
          {products.length === 0
            ? <p className="panel-line">אין כאן מוצרים. את הקטגוריה של מוצר בוחרים במסך המוצרים.</p>
            : products.map((product) => (
              <div className="row" key={product.product_id}>
                <Link className="panel-link" to={`/adminPanel/products?product=${product.product_id}`}>{product.product_name}</Link>
              </div>
            ))}
        </>
      )}
    </form>
  );
};

export default CategoryForm;
