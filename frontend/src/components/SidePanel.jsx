import React, { useRef } from "react";
import { Drawer, useMediaQuery } from "@mui/material";

// חלון צד לפרטים של שורה. בטלפון הוא עולה מלמטה. Escape ולחיצה בחוץ סוגרים אותו
const SidePanel = ({ title, open, onClose, isWide, children }) => {
  const isPhone = useMediaQuery("(max-width: 800px)");
  // בזמן הסגירה נשאר התוכן האחרון, כדי שהחלון לא יתרוקן לפני שהוא נעלם
  const last = useRef({ title, children });
  if (open) last.current = { title, children };

  return (
    <Drawer
      anchor={isPhone ? "bottom" : "left"}
      open={open}
      onClose={onClose}
      PaperProps={{ role: "dialog", "aria-modal": true, "aria-labelledby": "side-panel-title", className: isWide ? "side-panel wide-panel" : "side-panel", dir: "rtl" }}
    >
      <div className="side-panel-head">
        <h2 id="side-panel-title">{last.current.title}</h2>
        <button type="button" className="side-panel-close" aria-label="סגירה" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="side-panel-body">{last.current.children}</div>
    </Drawer>
  );
};

export default SidePanel;
