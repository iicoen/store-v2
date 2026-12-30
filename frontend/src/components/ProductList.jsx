import React from "react";
import { formatPrice } from "../format";

const LOW_STOCK = 10; // מתחת לכמות הזו הלקוח רואה כמה נשארו

const NoPicture = () => (
  <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round">
    <path d="M6 15 24 6l18 9v18l-18 9-18-9z M6 15l18 9 18-9 M24 24v18" />
  </svg>
);

const StockNote = ({ stock }) => {
  if (stock < 1 || stock >= LOW_STOCK) return null;
  return <p className="product-note">{stock === 1 ? "נשאר אחד" : `נשארו ${stock}`}</p>;
};

export const ProductListSkeleton = () => (
  <div className="products" role="status" aria-label="המוצרים נטענים">
    {[1, 2, 3, 4, 5, 6].map((key) => (
      <div className="product" key={key}>
        <div className="product-picture" />
        <div className="product-info"><div className="skeleton-line" /><div className="skeleton-line short" /></div>
      </div>
    ))}
  </div>
);

// quantityInCart: פונקציה שמקבלת מספר מוצר ומחזירה כמה ממנו כבר בסל
const ProductList = ({ products, quantityInCart, onAdd }) => (
  <div className="products">
    {products.map((product) => {
      const inCart = quantityInCart(product.product_id);
      const isSoldOut = product.quantity_in_stock < 1;
      return (
        <article className="product" key={product.product_id}>
          <div className="product-picture">
            {product.image_url ? <img src={product.image_url} alt={product.product_name} loading="lazy" /> : <NoPicture />}
          </div>
          <div className="product-info">
            <h2>{product.product_name}</h2>
            {product.description && <p>{product.description}</p>}
            <StockNote stock={product.quantity_in_stock} />
            {inCart > 0 && <p className="product-in-cart">בסל: {inCart}</p>}
          </div>
          <div className="product-buy">
            <span className="product-price">{formatPrice(product.price)}</span>
            <button
              type="button"
              className="btn"
              disabled={isSoldOut}
              onClick={() => onAdd(product)}
              aria-label={isSoldOut ? undefined : `הוספת ${product.product_name} לסל`}
            >
              {isSoldOut ? "אזל מהמלאי" : "הוספה לסל"}
            </button>
          </div>
        </article>
      );
    })}
  </div>
);

export default ProductList;
