import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import apiUrl from "../config.js";
import Cart, { cartTotal } from "./Cart";
import MessagePopup from "./MessagePopup";
import ProductList, { ProductListSkeleton } from "./ProductList";
import SiteHeader from "./SiteHeader";
import { formatPrice } from "../format";
import useTokenExpirationWatcher from "../hooks/useTokenExpirationWatcher";
import storeStorage from "../storeStorage";

const Online = () => {
  const [cart, setCart] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState(null); // null = כל המוצרים
  const [loadError, setLoadError] = useState("");
  const navigate = useNavigate();
  const [userName, setUserName] = useState(null);
  const [canManage, setCanManage] = useState(false);
  const [message, setMessage] = useState("");
  const token = storeStorage.getItem("token");
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(""); // ניהול מונח החיפוש
  const cartQueue = useRef(Promise.resolve()); // שינויי הסל נשלחים אחד אחרי השני
  const waitingChanges = useRef(0);
  const messageTimer = useRef(null);
  // קריאה ל-Hook
  useTokenExpirationWatcher();

  // החיפוש והקטגוריה פועלים יחד על רשימת המוצרים המלאה
  const visibleProducts = products.filter(
    (product) =>
      (selectedCategory === null || product.category_id === selectedCategory) &&
      product.product_name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  useEffect(() => {
    if (!token) {
      navigate("/login");
    } else {
      fetch(`${apiUrl}/verify-token`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.valid) {
            setUserName(data.userName);
            setCanManage(data.canManage);
            fetchCart(); // טוען את העגלה מהשרת
          } else {

            navigate("/login");
          }
        })
        .catch(() => navigate("/login"));
    }
  }, [navigate]);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await fetch(`${apiUrl}/api/products`);
        if (!response.ok) throw response;
        setProducts(await response.json());
      } catch (err) {
        console.error("Error loading products:", err);
        setLoadError("שגיאה בטעינת המוצרים. רענן את הדף ונסה שוב.");
      } finally {
        setIsLoading(false); // סיום טעינה
      }
    };

    const fetchcategories = async () => {
      try {
        const response = await fetch(`${apiUrl}/api/categories`);
        if (!response.ok) throw response;
        setCategories(await response.json());
      } catch (err) {
        console.error("Error loading categories:", err);
      }
    };

    fetchProducts();
    fetchcategories();
  }, []);

  // פונקציה לטעינת נתוני העגלה מהשרת
  const fetchCart = async () => {
    try {
      const response = await fetch(`${apiUrl}/api/cart`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (Array.isArray(data.cartItems)) {
        setCart(data.cartItems);
      }
    } catch (err) {
      console.error("Error loading cart:", err);
    }
  };

  const setLocalQuantity = (productId, quantity) => {
    setCart((current) => current.map((item) => (item.product_id === productId ? { ...item, quantity } : item)));
  };

  // הסל נטען מחדש רק אחרי השינוי האחרון, כדי שלחיצות מהירות לא יידרסו בכמות ישנה
  const changeCart = (path, method, body) => {
    waitingChanges.current += 1;
    cartQueue.current = cartQueue.current.then(async () => {
      try {
        const res = await fetch(`${apiUrl}${path}`, {
          method,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          ...(body && { body: JSON.stringify(body) }),
        });
        if (!res.ok) throw res;
      } catch (err) {
        await handleResponseError(err);
      }
      waitingChanges.current -= 1;
      if (waitingChanges.current === 0) await fetchCart();
    });
  };

  const addToCart = (product) => changeCart("/updateCart", "POST", { product_id: product.product_id, quantity: 1 });
  const updateCartItem = (productId, quantity) => {
    setLocalQuantity(productId, quantity);
    changeCart("/api/updateCartItem", "PUT", { product_id: productId, quantity });
  };
  const removeCartItem = (productId) => changeCart(`/api/removeCartItem?productId=${productId}`, "DELETE");
  const clearCart = () => changeCart("/api/clearCart", "DELETE");

  const errorMessages = {
    OUT_OF_STOCK: "המוצר כבר לא קיים במלאי",
    INVALID_QUANTITY: "הכמות חייבת להיות מספר שלם וחיובי.",
  };

  const showMessage = (text) => {
    clearTimeout(messageTimer.current);
    setMessage(text);
    messageTimer.current = setTimeout(() => setMessage(""), 3000);
  };

  const handleResponseError = async (err) => {
    let code;
    let available;
    if (err instanceof Response) {
      ({ code, available } = await err.json().catch(() => ({})));
    } else {
      console.error("Unexpected error:", err);
    }
    if (code === "INSUFFICIENT_STOCK") {
      showMessage(available > 0 ? `במלאי יש ${available} יחידות בלבד.` : "המוצר אזל מהמלאי.");
      return;
    }
    showMessage(errorMessages[code] || "שגיאה בלתי צפויה.");
  };

  // מעבר למצב מנהל. בדפדפן חדש השרת שולח קישור למייל, והכניסה תושלם ממנו
  const enterAdminMode = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/admin/enter`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ deviceToken: storeStorage.getItem("adminDevice") }),
      });
      const data = await res.json();
      if (!data.token) {
        clearTimeout(messageTimer.current);
        setMessage(data.message || "שגיאה במעבר למצב מנהל");
        return;
      }
      storeStorage.setItem("adminToken", data.token);
      navigate("/adminPanel");
    } catch {
      showMessage("שגיאה במעבר למצב מנהל. נסה שוב.");
    }
  };

  const signOut = () => {
    storeStorage.removeItem("token");
    storeStorage.removeItem("adminToken");
    navigate("/login");
  };

  const search = (
    <input
      type="search"
      className="text-input"
      aria-label="חיפוש מוצר"
      placeholder="חיפוש מוצר"
      value={searchTerm}
      onChange={(event) => setSearchTerm(event.target.value)}
    />
  );
  const quantityInCart = (productId) => Number(cart.find((item) => item.product_id === productId)?.quantity || 0);
  const tabs = [{ category_id: null, category_name: "כל המוצרים" }, ...categories];

  return (
    <>
      <SiteHeader search={search} homeLink="/online">
        {userName && <span>שלום {userName}</span>}
        {canManage && <button type="button" className="link" onClick={enterAdminMode}>מעבר למצב מנהל</button>}
        <button type="button" className="link" onClick={() => navigate("/previousInvoices")}>ההזמנות שלי</button>
        <button type="button" className="link" onClick={signOut}>יציאה</button>
        {cart.length > 0 && <a className="link to-cart" href="#cart">לסל, {formatPrice(cartTotal(cart))}</a>}
      </SiteHeader>
      <MessagePopup message={message} />

      <div className="shop">
        <main className="shop-main">
          <h1 className="page-heading">{tabs.find((tab) => tab.category_id === selectedCategory)?.category_name}</h1>
          <div className="chips">
            {tabs.map(({ category_id: id, category_name: name }) => (
              <button
                type="button"
                className="chip"
                key={id ?? "all"}
                aria-pressed={selectedCategory === id}
                onClick={() => setSelectedCategory(id)}
              >
                {name}
              </button>
            ))}
          </div>
          {isLoading && <ProductListSkeleton />}
          {loadError && <p className="error">{loadError}</p>}
          {!isLoading && !loadError && visibleProducts.length === 0 && <p>לא נמצאו מוצרים.</p>}
          <ProductList products={visibleProducts} quantityInCart={quantityInCart} onAdd={addToCart} />
        </main>
        <Cart
          items={cart}
          onType={setLocalQuantity}
          onSave={updateCartItem}
          onRemove={removeCartItem}
          onClear={clearCart}
          onOrder={() => navigate("/orderPage")}
        />
      </div>
    </>
  );
};

export default Online;
