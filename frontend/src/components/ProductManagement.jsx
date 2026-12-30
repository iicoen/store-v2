import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import apiUrl, { storeSlug } from "../config.js";
import ConfirmDialog from "./ConfirmDialog";
import InventoryImport from "./InventoryImport";
import ProductForm from "./ProductForm";
import ProductRows, { filterAndSort, isLowStock } from "./ProductRows";
import SidePanel from "./SidePanel";
import useNotice from "../hooks/useNotice";
import { downloadInventory } from "../inventoryFile";
import storeStorage from "../storeStorage";

const NO_FILTERS = { search: "", category: "", onlyLowStock: false };
const PAGE = 25;

const authHeaders = () => ({
  headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
});
const errorText = (error, fallback) => error.response?.data?.message || fallback;

// המוצר הפתוח נמצא בכתובת: ?product=12, או ?product=new להוספה
const ProductManagement = () => {
  const [products, setProducts] = useState(null); // null = עוד לא נטען
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState("name");
  const [shown, setShown] = useState(PAGE);
  const [isImporting, setIsImporting] = useState(false);
  const [question, setQuestion] = useState(null); // השאלה שמוצגת לפני מחיקה או יציאה בלי שמירה
  const [searchParams, setSearchParams] = useSearchParams();
  const [notice, notify] = useNotice();
  const isDirty = useRef(false);

  const fetchProducts = useCallback(async () => {
    try {
      const [productsResponse, categoriesResponse] = await Promise.all([
        axios.get(`${apiUrl}/api/products`),
        axios.get(`${apiUrl}/api/categories`),
      ]);
      setProducts(productsResponse.data);
      setCategories(categoriesResponse.data);
      setError("");
      return productsResponse.data;
    } catch (err) {
      setError(errorText(err, "שגיאה בטעינת המוצרים"));
      return null;
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const changeFilters = (changes) => {
    setFilters((current) => ({ ...current, ...changes }));
    setShown(PAGE);
  };

  const openId = searchParams.get("product");
  const isNew = openId === "new";
  const open = products?.find((product) => String(product.product_id) === openId);
  // המלאי שהוצג כשהחלון נפתח נשלח עם השמירה, כדי שהשרת לא ידרוס מכירה שהתבצעה בזמן העריכה
  const seenStock = useRef(null);
  const openProduct = (id) => setSearchParams({ product: id });
  const closePanel = () => {
    isDirty.current = false;
    setSearchParams({}, { replace: true });
  };
  useEffect(() => {
    seenStock.current = open ? open.quantity_in_stock : null;
    // רק כשנפתח מוצר אחר, ולא כשהרשימה מתרעננת ברקע
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.product_id]);

  const askBeforeClose = () => {
    if (!isDirty.current) return closePanel();
    return setQuestion({
      title: "לצאת בלי לשמור?",
      text: "השינויים שהקלדת יימחקו.",
      confirmLabel: "יציאה בלי שמירה",
      cancelLabel: "המשך עריכה",
      onConfirm: closePanel,
    });
  };

  const saveProduct = async (draft) => {
    try {
      if (open) {
        await axios.put(`${apiUrl}/api/admin/products/${open.product_id}`, { ...draft, expected_quantity: seenStock.current }, authHeaders());
      } else {
        await axios.post(`${apiUrl}/api/admin/products`, draft, authHeaders());
      }
    } catch (err) {
      if (err.response?.status === 409) {
        // ההודעה מראה את המלאי החדש, ולכן שמירה נוספת היא החלטה של המנהל
        const fresh = (await fetchProducts())?.find((product) => product.product_id === open?.product_id);
        if (fresh) seenStock.current = fresh.quantity_in_stock;
      }
      return errorText(err, "המוצר לא נשמר. נסה שוב.");
    }
    closePanel();
    notify(open ? "המוצר נשמר" : `המוצר "${draft.product_name.trim()}" נוסף`);
    fetchProducts();
    return undefined;
  };

  const askDelete = (product) => (run) => setQuestion({
    title: `למחוק את "${product.product_name}"?`,
    text: "אי אפשר לשחזר מוצר שנמחק.",
    confirmLabel: "מחיקת המוצר",
    onConfirm: () => run(async () => {
      try {
        await axios.delete(`${apiUrl}/api/admin/products/${product.product_id}`, authHeaders());
      } catch (err) {
        return errorText(err, "המוצר לא נמחק. נסה שוב.");
      }
      closePanel();
      notify("המוצר נמחק");
      fetchProducts();
      return undefined;
    }),
  });

  // עריכה מהירה מהרשימה. השגיאה מוצגת ליד השדה
  const quickSave = async (product, changes) => {
    try {
      await axios.patch(`${apiUrl}/api/admin/products/${product.product_id}`, changes, authHeaders());
      await fetchProducts();
    } catch (err) {
      if (err.response?.status === 409) fetchProducts();
      throw new Error(errorText(err, "שגיאה בשמירה. נסה שוב."));
    }
  };

  const download = async () => {
    try {
      await downloadInventory(products, categories, storeSlug);
    } catch (err) {
      console.error("Creating the Excel file failed:", err);
      notify("הקובץ לא נוצר. נסה שוב.");
    }
  };

  if (!products) {
    return (
      <div className="screen">
        <h1>מוצרים</h1>
        {error
          ? <><p className="error" role="alert">{error}</p><button type="button" className="btn" onClick={fetchProducts}>ניסיון נוסף</button></>
          : <div role="status" aria-label="המוצרים נטענים">{[1, 2, 3, 4, 5].map((key) => <div className="task" key={key}><div className="skeleton-line" /></div>)}</div>}
      </div>
    );
  }

  const categoryNames = new Map(categories.map((category) => [category.category_id, category.category_name]));
  const visible = filterAndSort(products, { ...filters, sort });
  const beforeStock = filterAndSort(products, { ...filters, onlyLowStock: false }); // המספרים שליד הכפתורים
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="screen">
      <div className="screen-head">
        <h1>מוצרים</h1>
        <button type="button" className="btn btn-main" onClick={() => openProduct("new")}>הוספת מוצר</button>
        <button type="button" className="btn" onClick={() => setIsImporting(true)}>עדכון מקובץ</button>
        {products.length > 0 && <button type="button" className="btn" onClick={download}>הורדה ל-Excel</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {products.length === 0 ? <p>עדיין אין מוצרים בחנות. אפשר להוסיף מוצר אחד, או להעלות קובץ Excel עם כולם.</p> : (
        <>
          <div className="filters">
            <input
              type="search"
              className="text-input"
              aria-label="חיפוש מוצר"
              placeholder="חיפוש מוצר"
              value={filters.search}
              onChange={(event) => changeFilters({ search: event.target.value })}
            />
            <select className="text-input" aria-label="קטגוריה" value={filters.category} onChange={(event) => changeFilters({ category: event.target.value })}>
              <option value="">כל הקטגוריות</option>
              {categories.map((category) => <option key={category.category_id} value={category.category_id}>{category.category_name}</option>)}
              {products.some((product) => !product.category_id) && <option value="none">בלי קטגוריה</option>}
            </select>
            <select className="text-input" aria-label="מיון" value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="name">לפי שם</option>
              <option value="cheap">מהזול ליקר</option>
              <option value="expensive">מהיקר לזול</option>
              <option value="stock">המלאי הנמוך קודם</option>
            </select>
          </div>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={!filters.onlyLowStock} onClick={() => changeFilters({ onlyLowStock: false })}>הכול {beforeStock.length}</button>
            <button type="button" className="chip" aria-pressed={filters.onlyLowStock} onClick={() => changeFilters({ onlyLowStock: true })}>מלאי נמוך {beforeStock.filter(isLowStock).length}</button>
          </div>
          <p className="list-summary">
            לחיצה על מחיר או מלאי משנה אותם במקום.
            {hasFilters && <button type="button" className="link" onClick={() => changeFilters(NO_FILTERS)}>ניקוי הסינון</button>}
          </p>

          {visible.length === 0 ? <p>אין מוצרים שמתאימים לסינון.</p> : (
            <ProductRows
              products={visible.slice(0, shown)}
              categoryNames={categoryNames}
              onOpen={(product) => openProduct(product.product_id)}
              onQuickSave={quickSave}
            />
          )}
          {visible.length > shown && <button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>הצגת עוד ({visible.length - shown})</button>}
        </>
      )}

      <SidePanel title={isNew ? "מוצר חדש" : "עריכת מוצר"} open={isNew || Boolean(open)} onClose={askBeforeClose}>
        {(isNew || open) && (
          <ProductForm key={openId} product={open} categories={categories} isDirtyRef={isDirty} onSave={saveProduct} onDelete={open && askDelete(open)} />
        )}
      </SidePanel>
      <InventoryImport
        open={isImporting}
        onClose={() => setIsImporting(false)}
        onSaved={(message) => { setIsImporting(false); notify(message); fetchProducts(); }}
      />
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

export default ProductManagement;
