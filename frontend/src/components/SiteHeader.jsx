import React from "react";
import { Link } from "react-router-dom";
import { useStore } from "../storeContext";
import "../css/store.css";

// הכותרת של כל מסכי הלקוח. children: הקישורים של המסך, search: שדה החיפוש של החנות
const SiteHeader = ({ search, children, homeLink = "/" }) => (
  <header className="site-header">
    <div className="site-header-inner">
      <Link className="site-name" to={homeLink}>{useStore().store_name}</Link>
      {search && <div className="site-search">{search}</div>}
      {children && <nav className="site-nav" aria-label="ניווט">{children}</nav>}
    </div>
  </header>
);

export default SiteHeader;
