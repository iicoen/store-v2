import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import HomePage from './components/HomePage';
import LoginPage from './components/LoginPage';
import Online from './components/Online';
import AdminVerify from "./components/AdminVerify";
import AdminPanel from './components/AdminPanel';
import OrderPage from './components/OrderPage';
import ForgotPassword from './components/ForgotPassword';
import ResetPassword from './components/ResetPassword';
import PreviousInvoices from './components/PreviousInvoices';
import NotFound from './components/NotFound';
import DemoNotice from './components/DemoNotice';
import StoreGate from './components/StoreGate';
import StoreTheme from './theme/StoreTheme';
import { StoreContext, useStore } from './storeContext';
import storeStorage from './storeStorage';
import apiUrl, { storeSlug } from './config';

// עד שיהיה דף ראשי כללי, כתובת בלי שם חנות מובילה לחנות הראשונה
const DEFAULT_STORE = "main";

// העיצוב נשמר בדפדפן, כדי שבכניסה הבאה הדף ייפתח בו מיד ולא יתחלף אחרי תשובת השרת
const LOOK_KEY = "look";
const savedLook = () => {
  try {
    return JSON.parse(storeStorage.getItem(LOOK_KEY)) || {};
  } catch {
    return {};
  }
};

// ממשק הניהול נשאר תמיד בעיצוב הנקי
const PageTheme = ({ children }) => {
  const { theme, accent_color } = useStore();
  const isAdmin = /^\/adminPanel(\/|$)/i.test(useLocation().pathname);
  return isAdmin
    ? <StoreTheme themeId="clean">{children}</StoreTheme>
    : <StoreTheme themeId={theme} accentColor={accent_color}>{children}</StoreTheme>;
};

function App() {
  const defaultStore = useStore();
  const [store, setStore] = useState(() => ({ ...defaultStore, ...savedLook() }));
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    if (!storeSlug) {
      window.location.replace(`/${DEFAULT_STORE}`);
      return;
    }
    axios.get(apiUrl).then(({ data }) => {
      if (!data.store_name) return;
      setStore(data);
      document.title = data.store_name;
    }).catch((error) => setIsMissing(error.response?.status === 404));
  }, []);

  const { slug, store_name, theme, accent_color, logo_version } = store;
  useEffect(() => {
    if (slug) storeStorage.setItem(LOOK_KEY, JSON.stringify({ store_name, theme, accent_color, logo_version }));
  }, [slug, store_name, theme, accent_color, logo_version]);

  // מסך ההגדרות מעדכן כאן שינוי, כדי שיופיע מיד בכל האתר
  const updateStore = useCallback((changes) => setStore((current) => ({ ...current, ...changes })), []);
  const storeValue = useMemo(() => ({ ...store, updateStore }), [store, updateStore]);

  if (!storeSlug) return null;
  if (isMissing) return <h1 style={{ textAlign: "center", marginTop: 80 }}>החנות לא נמצאה</h1>;

  // basename מוסיף את שם החנות לכל הכתובות, ולכן navigate("/login") נשאר בתוך החנות
  return (
    <StoreContext.Provider value={storeValue}>
      <Router basename={`/${storeSlug}`}>
        <PageTheme>
          <DemoNotice />
          <StoreGate>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<LoginPage key="register" startWithRegister />} />
              <Route path="/online" element={<Online />} />
              <Route path="/adminPanel/:section?" element={<AdminPanel />} />
              <Route path="/admin-verify/:code" element={<AdminVerify />} />
              <Route path="/orderPage" element={<OrderPage />} />
              <Route path="/forgotPassword" element={<ForgotPassword />} />
              <Route path="/reset-password/:token" element={<ResetPassword />} />
              <Route path="/previousInvoices" element={<PreviousInvoices />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </StoreGate>
        </PageTheme>
      </Router>
    </StoreContext.Provider>
  );
}

export default App;
