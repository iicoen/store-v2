import React, { useState, useEffect } from "react";
import ProductManagement from "./ProductManagement";
import CustomerManagement from "./CustomerManagement";
import OrderManagement from "./OrderManagement";
import Reports from "./Reports";
import CategoryManagement from "./CategoryManagement";
import StoreDesign from "./StoreDesign";
import StoreSettings from "./StoreSettings";
import { Box, Button, ButtonGroup, Dialog, DialogActions, DialogTitle, FormControlLabel, Paper, Switch, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import apiUrl from '../config.js';
import axios from "axios";
import storeStorage, { keyOf } from "../storeStorage";
import { saveStoreCode } from "../storeAccess";

const AdminPanel = () => {
  const [selectedSection, setSelectedSection] = useState("products");
  const [admin, setAdmin] = useState(null); // null = עוד לא אומת
  const [designDraft, setDesignDraft] = useState(null); // עיצוב שעוד לא נשמר
  const [isLeaving, setIsLeaving] = useState(false);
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

  // יציאה ממצב מנהל בלבד. המשתמש נשאר מחובר לחנות
  const leaveAdminMode = () => {
    storeStorage.removeItem("adminToken");
    navigate("/online");
  };

  const changeTwoStep = async (enabled) => {
    try {
      await axios.put(`${apiUrl}/api/admin/two-step`, { enabled }, {
        headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
      });
      setAdmin((current) => ({ ...current, twoStepLogin: enabled }));
    } catch (error) {
      alert(error.response?.data?.message || "שגיאה בשמירת ההגדרה");
    }
  };

  const renderSection = () => {
    switch (selectedSection) {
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
        return <StoreSettings />;
      default:
        return <ProductManagement />;
    }
  };

  if (!admin) {
    return null;
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        backgroundColor: "#f5f5f5",
        padding: "20px",
      }}
    >
      {/* כותרת */}
      <Typography
        variant="h4"
        align="center"
        sx={{
          color: "#333",
          fontWeight: "bold",
          marginBottom: "20px",
        }}
      >
        ברוכים הבאים לממשק מנהל
      </Typography>

      {/* כפתור יציאה */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          marginBottom: "20px", // מרווח אחרי הכפתור
        }}
      >
        <Button
          variant="contained"
          sx={{
            backgroundColor: "#ff5722", // כתום מותאם אישית
            color: "#fff", // צבע הטקסט
            "&:hover": {
              backgroundColor: "#e64a19", // צבע בעת ריחוף
            },
            fontWeight: "bold",
            padding: "10px 20px",
            fontSize: "16px",
          }}
          onClick={() => (designDraft ? setIsLeaving(true) : leaveAdminMode())}
        >
          חזרה לחנות
        </Button>
      </Box>

      <Dialog open={isLeaving} onClose={() => setIsLeaving(false)} dir="rtl">
        <DialogTitle>יש שינויים בעיצוב שלא נשמרו</DialogTitle>
        <DialogActions>
          <Button color="error" onClick={leaveAdminMode}>יציאה בלי לשמור</Button>
          <Button variant="contained" onClick={() => { setIsLeaving(false); setSelectedSection("design"); }}>חזרה לעיצוב</Button>
        </DialogActions>
      </Dialog>

      <Box sx={{ textAlign: "center", marginBottom: "20px" }}>
        <FormControlLabel
          control={<Switch checked={admin.twoStepLogin} onChange={(event) => changeTwoStep(event.target.checked)} />}
          label="אימות דו-שלבי: קישור במייל בכל דפדפן חדש"
        />
      </Box>

      {/* תפריט ניווט */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          marginBottom: "20px",
        }}
      >
        <ButtonGroup
          variant="contained"
          aria-label="Admin Panel Navigation"
          sx={{ boxShadow: "0px 2px 4px rgba(0,0,0,0.2)", flexWrap: "wrap", justifyContent: "center" }}
        >
          <Button
            color={selectedSection === "products" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("products")}
          >
            ניהול מוצרים
          </Button>
          <Button
            color={selectedSection === "customers" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("customers")}
          >
            ניהול לקוחות
          </Button>
          <Button
            color={selectedSection === "orders" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("orders")}
          >
            ניהול הזמנות
          </Button>
          <Button
            color={selectedSection === "reports" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("reports")}
          >
            דוחות
          </Button>
          <Button
            color={selectedSection === "categories" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("categories")}
          >
            ניהול קטגוריות
          </Button>
          <Button
            color={selectedSection === "design" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("design")}
          >
            עיצוב החנות
          </Button>
          <Button
            color={selectedSection === "settings" ? "primary" : "secondary"}
            onClick={() => setSelectedSection("settings")}
          >
            הגדרות חנות
          </Button>
        </ButtonGroup>
      </Box>

      {/* תוכן */}
      <Paper
        elevation={3}
        sx={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "20px",
          backgroundColor: "#fff",
        }}
      >
        {renderSection()}
      </Paper>
    </Box>
  );
};

export default AdminPanel;
