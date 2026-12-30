import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import apiUrl from "../config.js";
import SiteHeader from "./SiteHeader";
import { cartTotal } from "./Cart";
import { formatPrice } from "../format";
import useTokenExpirationWatcher from "../hooks/useTokenExpirationWatcher";
import storeStorage from "../storeStorage";

const PAYMENT_METHODS = [
  ["paypal", "PayPal (הדגמה)"],
  ["card", "כרטיס אשראי (הדגמה)"],
];
const CARD_FIELDS = [
  { name: "creditCardNumber", label: "מספר כרטיס אשראי", maxLength: 16, placeholder: "1234123412341234" },
  { name: "expiryDate", label: "תוקף (MM/YY)", maxLength: 5, placeholder: "MM/YY" },
  { name: "cardOwnerId", label: "מספר זהות של בעל הכרטיס", maxLength: 9, placeholder: "123456789" },
];

export default function OrderPage() {
  const [paymentMethod, setPaymentMethod] = useState("paypal");
  const [card, setCard] = useState({ creditCardNumber: "", expiryDate: "", cardOwnerId: "" });
  const [isProcessing, setIsProcessing] = useState(false);
  const [cartItems, setCartItems] = useState(null); // null = עוד לא נטען
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState(""); // הודעת השרת אחרי שההזמנה נשמרה

  const navigate = useNavigate();
  const token = storeStorage.getItem("token");
  // קריאה ל-Hook
  useTokenExpirationWatcher();

  useEffect(() => {
    if (!token) {
      navigate("/login");
    }
  }, [token, navigate]);

  // סיכום ההזמנה, כדי שהלקוח יראה מה הוא מזמין לפני האישור
  useEffect(() => {
    if (!token) return;
    fetch(`${apiUrl}/api/cart`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => (response.ok ? response.json() : Promise.reject(response)))
      .then((data) => setCartItems(data.cartItems || []))
      .catch((err) => {
        console.error("Error loading cart:", err);
        setError("שגיאה בטעינת הסל. רענן את הדף ונסה שוב.");
      });
  }, [token]);

  const handleOrder = async (event) => {
    event.preventDefault();
    setIsProcessing(true);
    setError("");

    try {
      // בדיקת פרטי הכרטיס נעשית בשרת, כדי שהכללים יהיו כתובים במקום אחד
      if (paymentMethod === "card") {
        const paymentResponse = await fetch(`${apiUrl}/api/validatePayment`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(card),
        });
        const validationResult = await paymentResponse.json();
        if (!validationResult.success) {
          setError(validationResult.message || "פרטי התשלום אינם תקינים");
          return;
        }
      }

      const response = await fetch(`${apiUrl}/api/checkout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (result.success) {
        setConfirmation(result.message);
      } else {
        setError(result.message || "שגיאה בביצוע ההזמנה");
      }
    } catch (err) {
      console.error("Error processing order:", err);
      setError("שגיאה בביצוע ההזמנה");
    } finally {
      setIsProcessing(false);
    }
  };

  const header = (
    <SiteHeader homeLink="/online">
      <Link className="link" to="/online">חזרה לחנות</Link>
    </SiteHeader>
  );

  if (confirmation) {
    return (
      <>
        {header}
        <main className="narrow">
          <h1 className="page-heading">תודה על ההזמנה</h1>
          <p role="status">{confirmation}</p>
          <Link className="btn btn-main" to="/previousInvoices">להזמנות שלי</Link>
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main className="narrow">
        <h1 className="page-heading">ביצוע הזמנה</h1>
        {cartItems?.length === 0 && <p>הסל ריק. אפשר לחזור לחנות ולהוסיף מוצרים.</p>}
        {cartItems?.length > 0 && (
          <form onSubmit={handleOrder}>
            {cartItems.map((item) => (
              <div className="row" key={item.product_id}>
                <span>{item.product_name}, {item.quantity} יח'</span>
                <span>{formatPrice(item.price * item.quantity)}</span>
              </div>
            ))}
            <div className="row row-total">
              <span>סה"כ לתשלום</span>
              <span>{formatPrice(cartTotal(cartItems))}</span>
            </div>

            <fieldset className="choices">
              <legend>אמצעי תשלום</legend>
              {PAYMENT_METHODS.map(([value, label]) => (
                <label className="choice" key={value}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={value}
                    checked={paymentMethod === value}
                    onChange={() => setPaymentMethod(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <p className="note">תשלום הדגמה: לא מתבצע חיוב. אל תזינו פרטי כרטיס אמיתיים.</p>

            {paymentMethod === "card" && (
              <div className="section">
                {CARD_FIELDS.map(({ name, label, ...input }) => (
                  <label className="field" key={name}>
                    {label}
                    <input
                      className="text-input"
                      autoComplete="off"
                      value={card[name]}
                      onChange={(event) => setCard((current) => ({ ...current, [name]: event.target.value }))}
                      {...input}
                    />
                  </label>
                ))}
              </div>
            )}

            <button type="submit" className="btn btn-main wide" disabled={isProcessing}>
              {isProcessing ? "מעבד..." : "אישור ההזמנה"}
            </button>
          </form>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </main>
    </>
  );
}
