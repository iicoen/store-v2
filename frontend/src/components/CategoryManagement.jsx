import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import apiUrl from "../config.js";
import CategoryForm from "./CategoryForm";
import ConfirmDialog, { leaveQuestion } from "./ConfirmDialog";
import SidePanel from "./SidePanel";
import useNotice from "../hooks/useNotice";
import storeStorage from "../storeStorage";

const authHeaders = () => ({ Authorization: `Bearer ${storeStorage.getItem("adminToken")}` });
const errorText = (error, fallback) => error.response?.data?.message || fallback;
export const countText = (count) => {
  if (count === 0) return "אין מוצרים";
  return count === 1 ? "מוצר אחד" : `${count} מוצרים`;
};

// הקטגוריה הפתוחה נמצאת בכתובת: ?category=12, או ?category=new להוספה
const CategoryManagement = () => {
  const [data, setData] = useState(null); // { categories, products }. null = עוד לא נטען
  const [error, setError] = useState("");
  const [question, setQuestion] = useState(null); // השאלה שמוצגת לפני מחיקה או יציאה בלי שמירה
  const [searchParams, setSearchParams] = useSearchParams();
  const [notice, notify] = useNotice();
  const isDirty = useRef(false);

  const load = useCallback(async () => {
    try {
      const [categories, products] = await Promise.all([
        axios.get(`${apiUrl}/api/categories`),
        axios.get(`${apiUrl}/api/products`),
      ]);
      setData({ categories: categories.data, products: products.data });
      setError("");
    } catch (err) {
      setError(errorText(err, "שגיאה בטעינת הקטגוריות"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) {
    return (
      <div className="screen">
        <h1>קטגוריות</h1>
        {error
          ? <><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={load}>ניסיון נוסף</button></>
          : <div role="status" aria-label="הקטגוריות נטענות">{[1, 2, 3].map((key) => <div className="task" key={key}><div className="skeleton-line" /></div>)}</div>}
      </div>
    );
  }

  const { categories, products } = data;
  const productsOf = (id) => products.filter((product) => product.category_id === id);
  const withoutCategory = products.filter((product) => !product.category_id).length;

  const openId = searchParams.get("category");
  const isNew = openId === "new";
  const open = categories.find((category) => String(category.category_id) === openId);
  const closePanel = () => {
    isDirty.current = false;
    setSearchParams({}, { replace: true });
  };
  const askBeforeClose = () => (isDirty.current ? setQuestion(leaveQuestion(closePanel)) : closePanel());
  const finish = (text) => {
    closePanel();
    notify(text);
    load();
  };

  const saveCategory = async (draft) => {
    try {
      if (open) await axios.put(`${apiUrl}/api/admin/categories/${open.category_id}`, draft, { headers: authHeaders() });
      else await axios.post(`${apiUrl}/api/admin/categories`, draft, { headers: authHeaders() });
    } catch (err) {
      return errorText(err, "הקטגוריה לא נשמרה. נסה שוב.");
    }
    return finish(open ? "השם עודכן" : "הקטגוריה נוספה");
  };

  const askDelete = (category) => (run) => {
    const count = productsOf(category.category_id).length;
    setQuestion({
      title: `למחוק את הקטגוריה "${category.category_name}"?`,
      text: count === 0
        ? "אין בה מוצרים."
        : `${count === 1 ? "מוצר אחד יישאר" : `${count} מוצרים יישארו`} בלי קטגוריה. המוצרים עצמם לא יימחקו.`,
      confirmLabel: "מחיקת הקטגוריה",
      onConfirm: () => run(async () => {
        try {
          // המספר שהוצג נשלח לשרת, כדי שלא יושפעו מוצרים שהמנהל לא ידע עליהם
          await axios.delete(`${apiUrl}/api/admin/categories/${category.category_id}`, {
            headers: authHeaders(),
            data: { expected_products: count },
          });
        } catch (err) {
          load();
          return errorText(err, "הקטגוריה לא נמחקה. נסה שוב.");
        }
        return finish("הקטגוריה נמחקה");
      }),
    });
  };

  return (
    <div className="screen">
      <div className="screen-head">
        <h1>קטגוריות</h1>
        <button type="button" className="btn btn-main" onClick={() => setSearchParams({ category: "new" })}>הוספת קטגוריה</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {categories.length === 0 ? <p>עדיין אין קטגוריות. קטגוריה עוזרת ללקוחות לסנן מוצרים בחנות.</p> : (
        <ul className="list">
          {categories.map((category) => (
            <li key={category.category_id}>
              <button type="button" className="list-row" aria-haspopup="dialog" onClick={() => setSearchParams({ category: category.category_id })}>
                <span className="list-main"><strong>{category.category_name}</strong></span>
                <span className="list-count">{countText(productsOf(category.category_id).length)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {withoutCategory > 0 && categories.length > 0 && <p className="list-summary">בלי קטגוריה: {countText(withoutCategory)}</p>}

      <SidePanel title={isNew ? "קטגוריה חדשה" : "עריכת קטגוריה"} open={isNew || Boolean(open)} onClose={askBeforeClose}>
        {(isNew || open) && (
          <CategoryForm
            key={openId}
            category={open}
            products={open ? productsOf(open.category_id) : []}
            isDirtyRef={isDirty}
            onSave={saveCategory}
            onDelete={open && askDelete(open)}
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

export default CategoryManagement;
