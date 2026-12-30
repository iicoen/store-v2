import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import apiUrl from "../config.js";
import AuthLayout from "./AuthLayout";

const getErrorMessage = (error) => {
  const message = error.response?.data?.message;
  if (message === "Invalid or expired token") return "הקישור לא תקין או שפג תוקפו. בקש קישור חדש.";
  // הודעות בעברית מהשרת מוצגות כמו שהן
  return /[א-ת]/.test(message || "") ? message : "שגיאה במהלך איפוס הסיסמה";
};

const ResetPassword = () => {
  const { token } = useParams(); // שליפת הטוקן מהנתיב
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const handleResetPassword = async (e) => {
    e.preventDefault();

    if (isSubmitting || isSuccess) {
      return;
    }

    if (password !== confirmPassword) {
      setMessage("הסיסמאות אינן תואמות");
      return;
    }

    setIsSubmitting(true);
    setMessage("");

    try {
      const response = await axios.post(`${apiUrl}/api/reset-password/${token}`, {
        password,
      });

      if (response.data.message === "Password updated successfully") {
        setIsSuccess(true);
        setMessage("הסיסמה עודכנה בהצלחה. מעבירים אותך לדף הכניסה...");
        redirectTimerRef.current = setTimeout(() => {
          navigate("/login", { replace: true });
        }, 3000);
      } else {
        setMessage(response.data.message);
        setIsSubmitting(false);
      }
    } catch (error) {
      setMessage(getErrorMessage(error));
      setIsSubmitting(false);
    }
  };

  const isLocked = isSubmitting || isSuccess;

  return (
    <AuthLayout title="איפוס סיסמה">
      <form onSubmit={handleResetPassword}>
        <label className="field">
          סיסמה חדשה
          <input
            type="password"
            required
            autoComplete="new-password"
            className="text-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLocked}
          />
        </label>
        <label className="field">
          אישור הסיסמה החדשה
          <input
            type="password"
            required
            autoComplete="new-password"
            className="text-input"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={isLocked}
          />
        </label>
        <div className="section">
          <button type="submit" className="btn btn-main wide" disabled={isLocked}>
            {isSuccess ? "הסיסמה עודכנה" : isSubmitting ? "מאפס סיסמה..." : "איפוס הסיסמה"}
          </button>
        </div>
      </form>
      {message && <p className={isSuccess ? "success" : "error"} role="status">{message}</p>}
    </AuthLayout>
  );
};

export default ResetPassword;
