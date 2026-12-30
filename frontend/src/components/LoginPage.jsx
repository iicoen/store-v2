import React, { useState } from "react";
import { TextField, Button, Box, Typography } from "@mui/material";
import { useLocation, useNavigate } from "react-router-dom";
import storeStorage from "../storeStorage";
import apiUrl from "../config.js";
import AuthLayout from "./AuthLayout";
import { enterAdminMode } from "../adminMode";

const LoginPage = ({ startWithRegister = false }) => {
  const [isLogin, setIsLogin] = useState(!startWithRegister);
  const navigate = useNavigate();
  // כניסת מנהל כשהחנות סגורה: ישר לממשק הניהול, ובלי הרשמה
  const isAdminLogin = useLocation().search === "?admin";

  const toggleForm = () => setIsLogin((prev) => !prev);

  const forgotPassword=()=>{
    navigate("/forgotPassword")
  }


  return (
    <AuthLayout title={isAdminLogin ? "כניסת מנהל" : isLogin ? "כניסה" : "הרשמה"}>
      {isLogin || isAdminLogin ? <LoginForm navigate={navigate} isAdminLogin={isAdminLogin} /> : <RegisterForm setIsLogin={setIsLogin} />}
      <div className="auth-links">
        {!isAdminLogin && (
          <button type="button" className="link" onClick={toggleForm}>
            {isLogin ? "אין לך חשבון? להרשמה" : "כבר יש לך חשבון? לכניסה"}
          </button>
        )}
        <button type="button" className="link" onClick={forgotPassword}>שכחתי סיסמה</button>
      </div>
    </AuthLayout>
  );
};

const LoginForm = ({ navigate, isAdminLogin }) => {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${apiUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await response.json();
      if (!response.ok){

        throw new Error(data.message || "שגיאה בהתחברות");
      }

      // שמירת הטוקן ב-Local Storage אם ההתחברות הצליחה
      storeStorage.setItem("token", data.token);
      storeStorage.removeItem("adminToken"); // אולי נשאר ממשתמש קודם בדפדפן הזה
      if (!isAdminLogin) return navigate("/online");
      const problem = await enterAdminMode();
      if (problem) setNotice(problem);
      else navigate("/adminPanel");
    } catch (err) {

      setError(err.message);


    }
  };

  return (
    <Box component="form" mt={2} onSubmit={handleLogin} noValidate>
      <TextField
        label="מייל או תעודת זהות"
        variant="outlined"
        fullWidth
        margin="normal"
        required
        autoComplete="username"
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
      />
      <TextField
        label="סיסמה"
        type="password"
        variant="outlined"
        fullWidth
        margin="normal"
        required
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" className="btn btn-main wide">כניסה</button>
      {notice && <Typography role="status" mt={2}>{notice}</Typography>}
      {error && (
        <Typography color="error" mt={2}>
          {error}
        </Typography>
      )}
    </Box>
  );
};

const RegisterForm = ({ setIsLogin }) => {
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    identity_number: "",
    address: "",
    phone: "",
    email: "",
    shipping_address: "",
    password: "",
    confirm_password: ""
  });
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");

  const handleChange = (e) =>
    setFormData((prevData) => ({ ...prevData, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      const response = await fetch(`${apiUrl}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await response.json();

      if (response.status === 201) {
        setMessageType("success");
        setMessage("המשתמש נוצר בהצלחה");
        setTimeout(() => setIsLogin(true), 2000); // חזרה למסך התחברות
      } else {
        handleErrorResponse(response, data);
      }
    } catch {
      setMessageType("error");
      setMessage("שגיאת שרת");
    }
  };

  const validateForm = () => {
    if (!formData.first_name || !formData.last_name || !formData.identity_number || !formData.email || !formData.password || !formData.confirm_password) {
      setMessageType("error");
      setMessage("לא מילאת את כל שדות החובה");
      return false;
    }
    if (formData.password !== formData.confirm_password) {
      setMessageType("error");
      setMessage("הסיסמאות אינן תואמות");
      return false;
    }
    return true;
  };

  const handleErrorResponse = (response, data) => {
    if (response.status === 409) {
      setMessageType("warning");
      setMessage(data.message);
    } else {
      setMessageType("error");
      setMessage(data.message || "אירעה שגיאה ברישום");
    }
  };

  return (
    <Box component="form" mt={2} onSubmit={handleSubmit} noValidate>
      <TextField label="שם פרטי" name="first_name" variant="outlined" fullWidth margin="normal" required onChange={handleChange} />
      <TextField label="שם משפחה" name="last_name" variant="outlined" fullWidth margin="normal" required onChange={handleChange} />
      <TextField label="מספר זהות" name="identity_number" variant="outlined" fullWidth margin="normal" required onChange={handleChange} />
      <TextField label="כתובת מגורים" name="address" variant="outlined" fullWidth margin="normal" onChange={handleChange} />
      <TextField label="טלפון" name="phone" variant="outlined" fullWidth margin="normal" onChange={handleChange} />
      <TextField label="אימייל" name="email" type="email" variant="outlined" fullWidth margin="normal" required onChange={handleChange} />
      <TextField label="כתובת למשלוח מוצרים" name="shipping_address" variant="outlined" fullWidth margin="normal" onChange={handleChange} />
      <TextField label="בחר סיסמה" name="password" type="password" autoComplete="new-password" variant="outlined" fullWidth margin="normal" required onChange={handleChange} />
      <TextField label="אמת סיסמה" name="confirm_password" type="password" autoComplete="new-password" variant="outlined" fullWidth margin="normal" required onChange={handleChange} />

      <button type="submit" className="btn btn-main wide">הרשמה</button>

      {message && (
        <Typography variant="body1" color={getColor(messageType)} mt={2}>
          {message} 
          {messageType === "warning" && (
            <Button onClick={() => setIsLogin(true)} color="primary" variant="text">
              התחבר
            </Button>
          )}
        </Typography>
      )}
    </Box>
  );
};

// צבעי ההודעות לפי העיצוב של החנות
const getColor = (type) => ({ success: "success.main", error: "error" }[type] || "text.primary");

export default LoginPage;
