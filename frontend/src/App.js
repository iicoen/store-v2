import React, { useEffect, useState } from "react";
import axios from "axios";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import HomePage from './components/HomePage';
import LoginPage from './components/LoginPage';
import Online from './components/Online';
import AdminVerify from "./components/AdminVerify";
import AdminPanel from './components/AdminPanel';
import OrderPage from './components/OrderPage';
import ForgotPassword from './components/ForgotPassword';
import ResetPassword from './components/ResetPassword';
import PreviousInvoices from './components/PreviousInvoices';
import apiUrl, { storeSlug } from './config';

// עד שיהיה דף ראשי כללי, כתובת בלי שם חנות מובילה לחנות הראשונה
const DEFAULT_STORE = "main";

function App() {
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    if (!storeSlug) {
      window.location.replace(`/${DEFAULT_STORE}`);
      return;
    }
    axios.get(apiUrl).catch((error) => setIsMissing(error.response?.status === 404));
  }, []);

  if (!storeSlug) return null;
  if (isMissing) return <h1 style={{ textAlign: "center", marginTop: 80 }}>החנות לא נמצאה</h1>;

  // basename מוסיף את שם החנות לכל הכתובות, ולכן navigate("/login") נשאר בתוך החנות
  return (
    <Router basename={`/${storeSlug}`}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/online" element={<Online />} />
        <Route path="/adminPanel" element={<AdminPanel />} />
        <Route path="/admin-verify/:code" element={<AdminVerify />} />
        <Route path="/orderPage" element={<OrderPage />} />
        <Route path="/forgotPassword" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/previousInvoices" element={<PreviousInvoices />} />

      </Routes>
    </Router>
  );
}

export default App;
