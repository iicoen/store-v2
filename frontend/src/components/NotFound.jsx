import React from "react";
import { Link } from "react-router-dom";
import AuthLayout from "./AuthLayout";

const NotFound = () => (
  <AuthLayout title="הדף לא נמצא">
    <p>ייתכן שהכתובת שגויה או שהדף הוסר.</p>
    <div className="auth-links">
      <Link to="/" className="link">לדף הבית</Link>
    </div>
  </AuthLayout>
);

export default NotFound;
