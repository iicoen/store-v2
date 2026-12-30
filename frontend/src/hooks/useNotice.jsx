import React, { useCallback, useState } from "react";
import { Button, Portal, Snackbar } from "@mui/material";

// הודעה קצרה בתחתית המסך אחרי פעולה. undo: פונקציה שמבטלת את הפעולה, אם אפשר
const useNotice = () => {
  const [notice, setNotice] = useState(null);
  const notify = useCallback((text, undo) => setNotice({ text, undo }), []);

  // מחוץ לדף, כדי שחלון צד פתוח לא יסתיר את ההודעה מקורא מסך
  const element = (
    <Portal><Snackbar
      open={notice !== null}
      autoHideDuration={6000}
      onClose={(event, reason) => { if (reason !== "clickaway") setNotice(null); }}
      message={notice?.text}
      action={notice?.undo && <Button size="small" sx={{ color: "inherit", textDecoration: "underline" }} onClick={notice.undo}>ביטול</Button>}
      className="admin-notice"
      dir="rtl"
    /></Portal>
  );
  return [element, notify];
};

export default useNotice;
