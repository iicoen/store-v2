import React from "react";
import { useStore } from "../storeContext";
import "../css/store.css";

const DemoNotice = () =>
  useStore().demo_notice ? (
    <p className="demo-notice" role="note">
      <strong>אתר הדגמה.</strong> לא נמכרים מוצרים ולא מתבצע חיוב. אין להזין פרטים אמיתיים.
    </p>
  ) : null;

export default DemoNotice;
