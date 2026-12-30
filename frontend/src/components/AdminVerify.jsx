import React, { useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import apiUrl from "../config.js";
import AuthLayout from "./AuthLayout";
import storeStorage from "../storeStorage";

// הדף שנפתח מהקישור במייל. הכניסה בלחיצה, כדי שתוכנה שסורקת קישורים לא תנצל אותו
const AdminVerify = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const confirmLogin = async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await axios.post(`${apiUrl}/api/admin/verify-link`, { code });
      storeStorage.setItem("adminToken", response.data.token);
      storeStorage.setItem("adminDevice", response.data.deviceToken);
      navigate("/adminPanel", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "שגיאה באישור הכניסה. נסה שוב.");
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout title="אישור כניסת מנהל">
      <p>אחרי האישור, הדפדפן הזה יזוהה למשך 30 יום ולא תצטרך קישור נוסף.</p>
      <button type="button" className="btn btn-main wide" onClick={confirmLogin} disabled={isLoading}>
        כניסה לממשק הניהול
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </AuthLayout>
  );
};

export default AdminVerify;
