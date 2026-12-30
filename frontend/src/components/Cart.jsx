import React from "react";
import { formatPrice } from "../format";

export const cartTotal = (items) => items.reduce((sum, item) => sum + item.price * item.quantity, 0);

// onType: הקלדה בשדה, לפני שנשמרה. onSave: שמירת הכמות בשרת
const Cart = ({ items, onType, onSave, onRemove, onClear, onOrder }) => (
  <aside className="cart" id="cart" aria-label="סל הקניות">
    <div className="cart-head">
      <h2>הסל שלך</h2>
      {items.length > 0 && <button type="button" className="link" onClick={onClear}>ריקון הסל</button>}
    </div>
    {items.length === 0 && <p>הסל ריק. אפשר להוסיף מוצרים מהרשימה.</p>}

    {items.map(({ product_id: id, product_name: name, price, quantity }) => (
      <div className="cart-line" key={id}>
        <div className="cart-line-top">
          <span>{name}</span>
          <span>{formatPrice(price * quantity)}</span>
        </div>
        <div className="cart-line-actions">
          <div className="steps">
            <button
              type="button"
              className="step"
              aria-label={`פחות ${name}`}
              onClick={() => (Number(quantity) > 1 ? onSave(id, Number(quantity) - 1) : onRemove(id))}
            >
              −
            </button>
            <input
              className="step-input"
              inputMode="numeric"
              aria-label={`כמות של ${name}`}
              value={quantity}
              onChange={(event) => onType(id, event.target.value.replace(/\D/g, ""))}
              onBlur={(event) => onSave(id, Number(event.target.value))}
            />
            <button type="button" className="step" aria-label={`עוד ${name}`} onClick={() => onSave(id, Number(quantity) + 1)}>
              +
            </button>
          </div>
          <button type="button" className="link" aria-label={`הסרת ${name}`} onClick={() => onRemove(id)}>הסרה</button>
        </div>
      </div>
    ))}

    {items.length > 0 && (
      <>
        <div className="cart-total">
          <span>סה"כ</span>
          <span>{formatPrice(cartTotal(items))}</span>
        </div>
        <button type="button" className="btn btn-main" onClick={onOrder}>להזמנה</button>
      </>
    )}
  </aside>
);

export default Cart;
