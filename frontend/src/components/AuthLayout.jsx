import React from "react";
import SiteHeader from "./SiteHeader";

// המסגרת של מסכי הכניסה, ההרשמה ואיפוס הסיסמה
const AuthLayout = ({ title, children }) => (
  <>
    <SiteHeader />
    <main className="auth">
      <h1>{title}</h1>
      {children}
    </main>
  </>
);

export default AuthLayout;
