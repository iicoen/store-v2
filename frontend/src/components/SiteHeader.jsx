import React from "react";
import { Link } from "react-router-dom";
import apiUrl from "../config.js";
import { useStore } from "../storeContext";
import "../css/store.css";

// logo_preview: לוגו שעוד לא נשמר, רק בתצוגה המקדימה שבניהול
const StoreName = () => {
  const { store_name, logo_version, logo_preview } = useStore();
  const src = logo_preview || (logo_version && `${apiUrl}/api/logo?v=${logo_version}`);
  return src ? <img className="site-logo" src={src} alt={store_name} /> : store_name;
};

// הכותרת של כל מסכי הלקוח. children: הקישורים של המסך, search: שדה החיפוש של החנות
const SiteHeader = ({ search, children, homeLink = "/" }) => (
  <header className="site-header">
    <div className="site-header-inner">
      <Link className="site-name" to={homeLink}><StoreName /></Link>
      {search && <div className="site-search">{search}</div>}
      {children && <nav className="site-nav" aria-label="ניווט">{children}</nav>}
    </div>
  </header>
);

export default SiteHeader;
