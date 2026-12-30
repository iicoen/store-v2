import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import AuthLayout from "./AuthLayout";
import { useStore } from "../storeContext";
import { LOCKED_EVENT, checkStoreCode, getStoreCode, saveStoreCode } from "../storeAccess";

// מסכים שנחוצים למנהל, ולכן פתוחים גם כשהחנות סגורה
const isOpenPage = ({ pathname, search }) =>
  /^\/(adminPanel|admin-verify|forgotPassword|reset-password)(\/|$)/i.test(pathname) || (pathname === "/login" && search === "?admin");

// כשהמנהל סגר את החנות מוצג מסך קוד במקום הדפים. החסימה עצמה נעשית בשרת
const StoreGate = ({ children }) => {
  const { is_locked } = useStore();
  const location = useLocation();
  const [isBlocked, setIsBlocked] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    const block = () => setIsBlocked(true);
    window.addEventListener(LOCKED_EVENT, block);
    return () => window.removeEventListener(LOCKED_EVENT, block);
  }, []);

  useEffect(() => {
    if (!is_locked) setIsBlocked(false);
    else if (!getStoreCode()) setIsBlocked(true);
    else checkStoreCode().then((status) => setIsBlocked(status !== 200)).catch(() => {});
  }, [is_locked]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsChecking(true);
    setError("");
    try {
      // בכותרת של בקשה מותרים רק תווים באנגלית, וכאלה הם גם כל הקודים
      const isPossible = /^[A-Za-z0-9-]+$/.test(code.trim());
      if (isPossible) saveStoreCode(code.trim());
      const status = isPossible ? await checkStoreCode() : 0;
      if (status === 200) setIsBlocked(false);
      else {
        saveStoreCode("");
        setError(status === 429 ? "יותר מדי ניסיונות. נסו שוב בעוד 15 דקות." : "הקוד שגוי. בדקו אותיות גדולות וקטנות.");
      }
    } catch {
      setError("אין תשובה מהשרת. נסו שוב בעוד דקה.");
    }
    setIsChecking(false);
  };

  if (!isBlocked || isOpenPage(location)) return children;

  return (
    <AuthLayout title="החנות פתוחה למוזמנים בלבד">
      <p>יש להקליד את קוד הכניסה שקיבלתם מבעל החנות.</p>
      <form onSubmit={handleSubmit}>
        <label className="field">
          קוד כניסה
          <input
            className="text-input"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            aria-invalid={error !== ""}
            aria-describedby="code-error"
          />
        </label>
        <p id="code-error" className="error" role="alert">{error}</p>
        <button type="submit" className="btn btn-main wide" disabled={isChecking || code.trim() === ""}>כניסה לחנות</button>
      </form>
      <div className="auth-links">
        <Link className="link" to="/login?admin">כניסת מנהל</Link>
      </div>
    </AuthLayout>
  );
};

export default StoreGate;
