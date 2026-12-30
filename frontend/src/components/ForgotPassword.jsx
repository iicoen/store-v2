import React, { useState } from "react";
import axios from "axios";
import apiUrl from "../config.js";
import AuthLayout from "./AuthLayout";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    try {
      const response = await axios.post(`${apiUrl}/api/forgot-password`, { email });

      setIsError(false);
      setMessage(response.data.message);
      
    } catch (error) {
      setIsError(true);
      setMessage(error.response?.data?.message || "שגיאה: לא ניתן לשלוח מייל לאיפוס סיסמה");
    }
  };

  return (
    <AuthLayout title="שכחת סיסמה?">
      <form onSubmit={handleForgotPassword}>
        <label className="field">
          כתובת המייל שלך
          <input
            type="email"
            required
            autoComplete="email"
            className="text-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className="section">
          <button type="submit" className="btn btn-main wide">שליחת קישור לאיפוס הסיסמה</button>
        </div>
      </form>
      {message && <p className={isError ? "error" : "success"} role="status">{message}</p>}
    </AuthLayout>
  );
};

export default ForgotPassword;
