import React, { useRef, useState } from "react";
import { formatPrice } from "../format";

export const isLowStock = (product) => product.quantity_in_stock < product.recommended_quantity;

const SORTS = {
  name: (a, b) => a.product_name.localeCompare(b.product_name, "he"),
  cheap: (a, b) => a.price - b.price,
  expensive: (a, b) => b.price - a.price,
  stock: (a, b) => a.quantity_in_stock - b.quantity_in_stock,
};

// category: מספר הקטגוריה כטקסט, "none" למוצרים בלי קטגוריה, או ריק לכולם
export function filterAndSort(products, { search = "", category = "", onlyLowStock = false, sort = "name" }) {
  const text = search.trim().toLowerCase();
  return products
    .filter((product) => product.product_name.toLowerCase().includes(text)
      && (!category || String(product.category_id ?? "none") === category)
      && (!onlyLowStock || isLowStock(product)))
    .sort(SORTS[sort]);
}

// ערך שלוחצים עליו כדי לערוך. Enter או יציאה מהשדה שומרים, Escape מבטל
const EditableValue = ({ label, value, display, step, onSave }) => {
  const [draft, setDraft] = useState(null); // null = לא בעריכה
  const [error, setError] = useState("");
  const isSaving = useRef(false); // Enter סוגר את השדה, וזה מפעיל גם את היציאה ממנו
  const returnFocus = useRef(false); // אחרי Enter או Escape המיקוד חוזר לכפתור

  const close = () => {
    setDraft(null);
    setError("");
  };

  const save = async () => {
    if (draft === null || isSaving.current) return;
    if (draft.trim() !== "" && Number(draft) === Number(value)) return close();
    isSaving.current = true;
    try {
      await onSave(draft);
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      isSaving.current = false;
    }
  };

  if (draft === null) {
    return (
      <button
        type="button"
        className="value-edit"
        aria-label={`${label}: ${display}, לעריכה`}
        autoFocus={returnFocus.current}
        onClick={() => { returnFocus.current = false; setDraft(String(value)); }}
      >
        {display}
      </button>
    );
  }
  return (
    <span className="value-form">
      <input
        type="number"
        className="text-input"
        autoFocus
        min="0"
        step={step}
        value={draft}
        aria-label={label}
        aria-invalid={Boolean(error)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => { setDraft(event.target.value); setError(""); }}
        onBlur={() => (error ? close() : save())} // אחרי שגיאה, יציאה מהשדה מבטלת ולא מנסה שוב
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== "Escape") return;
          returnFocus.current = true;
          if (event.key === "Enter") save();
          else close();
        }}
      />
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
};

const StockTag = ({ product }) => {
  if (product.quantity_in_stock === 0) return <span className="tag tag-danger">אזל</span>;
  return isLowStock(product) ? <span className="tag tag-warning">מלאי נמוך</span> : null;
};

const ProductRows = ({ products, categoryNames, onOpen, onQuickSave }) => {
  const hasPictures = products.some((product) => product.image_url);
  return (
    <ul className="list">
      {products.map((product) => (
        <li className="product-row" key={product.product_id}>
          <button type="button" className="list-row" aria-haspopup="dialog" onClick={() => onOpen(product)}>
            {hasPictures && <span className="thumb">{product.image_url && <img src={product.image_url} alt="" loading="lazy" onError={(event) => { event.target.style.display = "none"; }} />}</span>}
            <span className="list-main">
              <strong>{product.product_name}</strong>
              <small>{categoryNames.get(product.category_id) || "בלי קטגוריה"}</small>
            </span>
            <StockTag product={product} />
          </button>
          <EditableValue
            label={`מחיר של ${product.product_name}`}
            value={product.price}
            display={formatPrice(product.price)}
            step="0.01"
            onSave={(value) => onQuickSave(product, { price: value })}
          />
          <EditableValue
            label={`מלאי של ${product.product_name}`}
            value={product.quantity_in_stock}
            display={`${product.quantity_in_stock} במלאי`}
            step="1"
            onSave={(value) => onQuickSave(product, { quantity_in_stock: value, expected_quantity: product.quantity_in_stock })}
          />
        </li>
      ))}
    </ul>
  );
};

export default ProductRows;
