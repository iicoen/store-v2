import React, { useState, useEffect } from "react";
import { NavLink, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Button, Dialog, DialogActions, DialogTitle, Drawer } from "@mui/material";
import AdminIcon from "./AdminIcon";
import AdminToday from "./AdminToday";
import ProductManagement from "./ProductManagement";
import CustomerManagement from "./CustomerManagement";
import OrderManagement from "./OrderManagement";
import Reports from "./Reports";
import CategoryManagement from "./CategoryManagement";
import StoreDesign from "./StoreDesign";
import StoreSettings from "./StoreSettings";
import NotFound from "./NotFound";
import apiUrl from '../config.js';
import storeStorage, { keyOf } from "../storeStorage";
import { saveStoreCode } from "../storeAccess";
import { useStore } from "../storeContext";
import "../css/admin.css";

// path: הכתובת של המסך, למשל /adminPanel/orders. כך כפתור "אחורה" ורענון נשארים במסך הנכון
const SECTIONS = [
  { path: "", label: "היום", icon: "today" },
  { path: "orders", label: "הזמנות", icon: "orders" },
  { path: "products", label: "מוצרים", icon: "products" },
  { path: "categories", label: "קטגוריות", icon: "categories" },
  { path: "customers", label: "לקוחות", icon: "customers" },
  { path: "reports", label: "דוחות", icon: "reports" },
  { path: "design", label: "עיצוב החנות", icon: "design" },
  { path: "settings", label: "הגדרות", icon: "settings" },
];
const ON_PHONE = 3; // כמה מסכים מופיעים בתפריט התחתון בטלפון. השאר תחת "עוד"

const SectionLink = ({ path, label, icon, onClick }) => (
  <NavLink className="admin-link" to={path ? `/adminPanel/${path}` : "/adminPanel"} end onClick={onClick}>
    <AdminIcon name={icon} />
    {label}
  </NavLink>
);

const AdminPanel = () => {
  const { section = "" } = useParams();
  const { store_name } = useStore();
  const [admin, setAdmin] = useState(null); // null = עוד לא אומת
  const [designDraft, setDesignDraft] = useState(null); // עיצוב שעוד לא נשמר
  const [isLeaving, setIsLeaving] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navigate = useNavigate();

  // סגירת הדפדפן כשיש עיצוב שלא נשמר מציגה אזהרה
  useEffect(() => {
    if (!designDraft) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [designDraft]);

  useEffect(() => {
    const verifyToken = async () => {
      const token = storeStorage.getItem("adminToken");
      if (!token) {
        navigate("/online");
        return;
      }
      try {
        const response = await axios.get(`${apiUrl}/api/admin/verify`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        saveStoreCode(response.data.accessCode); // לפני המסכים, כי הם טוענים מוצרים גם מחנות סגורה
        setAdmin(response.data.admin);
      } catch (error) {
        console.error("Token verification failed:", error.response?.data);
        storeStorage.removeItem("adminToken");
        setAdmin(null);
        navigate("/online");
      }
    };

    const handleStorageChange = (event) => {
      if (event.key === keyOf("adminToken") && !event.newValue) {
        setAdmin(null);
        navigate("/online");
      }
    };

    verifyToken();
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [navigate]);

  // בכל מעבר מסך מתחילים מלמעלה
  useEffect(() => {
    window.scrollTo(0, 0); // בלי להחזיר את הערך: בדפדפן חדש הוא Promise, ו-React מצפה כאן לפונקציה
  }, [section]);

  // יציאה ממצב מנהל בלבד. המשתמש נשאר מחובר לחנות
  const leaveAdminMode = () => {
    storeStorage.removeItem("adminToken");
    navigate("/online");
  };
  const askToLeave = () => (designDraft ? setIsLeaving(true) : leaveAdminMode());

  const changeTwoStep = async (enabled) => {
    await axios.put(`${apiUrl}/api/admin/two-step`, { enabled }, {
      headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
    });
    setAdmin((current) => ({ ...current, twoStepLogin: enabled }));
  };

  const renderSection = () => {
    switch (section) {
      case "":
        return <AdminToday />;
      case "products":
        return <ProductManagement />;
      case "customers":
        return <CustomerManagement isMainAdmin={admin.isMainAdmin} />;
      case "orders":
        return <OrderManagement />;
      case "reports":
        return <Reports />;
      case "categories":
        return <CategoryManagement />;
      case "design":
        return <StoreDesign draft={designDraft} onDraftChange={setDesignDraft} />;
      case "settings":
        return <StoreSettings twoStepLogin={admin.twoStepLogin} onTwoStepChange={changeTwoStep} />;
      default:
        return null;
    }
  };

  if (!SECTIONS.some(({ path }) => path === section)) return <NotFound />;
  if (!admin) return null;

  const backToStore = (
    <button type="button" className="admin-link" onClick={askToLeave}>
      <AdminIcon name="store" />
      חזרה לחנות
    </button>
  );
  const isInMenu = SECTIONS.findIndex(({ path }) => path === section) >= ON_PHONE;

  return (
    <div className="admin">
      <nav className="admin-side" aria-label="ניהול החנות">
        <p className="admin-store">{store_name}<small>ניהול</small></p>
        {SECTIONS.map((item) => <SectionLink key={item.path} {...item} />)}
        <div className="admin-side-end">{backToStore}</div>
      </nav>

      <main className="admin-main">{renderSection()}</main>

      <nav className="admin-bottom" aria-label="ניהול החנות">
        {SECTIONS.slice(0, ON_PHONE).map((item) => <SectionLink key={item.path} {...item} />)}
        <button type="button" className={isInMenu ? "admin-link active" : "admin-link"} aria-haspopup="dialog" onClick={() => setIsMenuOpen(true)}>
          <AdminIcon name="more" />
          עוד
        </button>
      </nav>
      <Drawer anchor="bottom" open={isMenuOpen} onClose={() => setIsMenuOpen(false)}>
        <nav className="admin-menu" dir="rtl" aria-label="מסכים נוספים">
          {SECTIONS.slice(ON_PHONE).map((item) => <SectionLink key={item.path} {...item} onClick={() => setIsMenuOpen(false)} />)}
          {backToStore}
        </nav>
      </Drawer>

      <Dialog open={isLeaving} onClose={() => setIsLeaving(false)} dir="rtl">
        <DialogTitle>יש שינויים בעיצוב שלא נשמרו</DialogTitle>
        <DialogActions>
          <Button color="error" onClick={leaveAdminMode}>יציאה בלי לשמור</Button>
          <Button variant="contained" onClick={() => { setIsLeaving(false); setIsMenuOpen(false); navigate("/adminPanel/design"); }}>חזרה לעיצוב</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default AdminPanel;
