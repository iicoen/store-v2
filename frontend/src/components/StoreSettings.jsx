import React, { useEffect, useState } from "react";
import axios from "axios";
import { Box, Button, FormControlLabel, Switch, TextField, Typography } from "@mui/material";
import apiUrl from "../config.js";
import storeStorage from "../storeStorage";
import { saveStoreCode } from "../storeAccess";
import { useStore } from "../storeContext";

const authHeaders = () => ({ headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` } });

// twoStepLogin הוא הגדרה של המנהל שמחובר עכשיו, ולא של החנות
const StoreSettings = ({ twoStepLogin, onTwoStepChange }) => {
  const { updateStore } = useStore();
  const [settings, setSettings] = useState(null);
  const [code, setCode] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState({ text: "", isError: false });

  useEffect(() => {
    axios.get(`${apiUrl}/api/admin/settings`, authHeaders())
      .then(({ data }) => {
        setSettings(data);
        setCode(data.accessCode);
      })
      .catch(() => setMessage({ text: "שגיאה בטעינת ההגדרות. רענן את הדף ונסה שוב.", isError: true }));
  }, []);

  const save = async (changes, successText) => {
    setIsSaving(true);
    setMessage({ text: "", isError: false });
    try {
      const { data } = await axios.put(`${apiUrl}/api/admin/settings`, changes, authHeaders());
      saveStoreCode(data.accessCode); // כדי שהמנהל עצמו לא ייחסם בחנות
      setSettings(data);
      updateStore({ demo_notice: data.demoNotice, is_locked: data.isLocked });
      setMessage({ text: successText, isError: false });
    } catch (error) {
      setMessage({ text: error.response?.data?.message || "ההגדרה לא נשמרה. נסה שוב.", isError: true });
    }
    setIsSaving(false);
  };

  const changeTwoStep = async (enabled) => {
    setIsSaving(true);
    try {
      await onTwoStepChange(enabled);
      setMessage({ text: enabled ? "בכל דפדפן חדש יישלח אליך קישור במייל" : "האימות הדו-שלבי כבוי", isError: false });
    } catch (error) {
      setMessage({ text: error.response?.data?.message || "ההגדרה לא נשמרה. נסה שוב.", isError: true });
    }
    setIsSaving(false);
  };

  const newCode = code.trim();
  const isCodeChanged = settings !== null && newCode !== settings.accessCode;
  const isDisabled = settings === null || isSaving;

  const toggleLock = (isLocked) =>
    save(
      isLocked ? { isLocked, accessCode: newCode } : { isLocked },
      isLocked ? "החנות סגורה. נכנסים אליה עם הקוד" : "החנות פתוחה לכולם"
    );

  const saveCode = (event) => {
    event.preventDefault();
    save({ accessCode: newCode }, settings.isLocked ? "הקוד הוחלף. מי שנכנס עם הקוד הקודם יצטרך את החדש" : "הקוד נשמר");
  };

  return (
    <Box sx={{ maxWidth: 640, padding: "10px" }}>
      <Typography variant="h5" gutterBottom>הגדרות חנות</Typography>

      <Typography variant="h6" component="h3" sx={{ marginTop: 3 }}>כניסה לחנות</Typography>
      <FormControlLabel
        control={
          <Switch
            checked={settings?.isLocked === true}
            disabled={isDisabled || (!settings.isLocked && newCode === "")}
            onChange={(event) => toggleLock(event.target.checked)}
          />
        }
        label="חנות סגורה: נכנסים רק עם קוד"
      />
      <Typography variant="body2" color="text.secondary">
        את הקוד נותנים למוזמנים. הוא לא פותח את ממשק הניהול, ומנהל יכול להיכנס גם בלעדיו.
        {settings && !settings.isLocked && newCode === "" && " כדי לסגור את החנות, קובעים קודם קוד."}
      </Typography>
      <Box component="form" onSubmit={saveCode} sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 1.5, marginTop: 2 }}>
        <TextField
          size="small"
          label="קוד כניסה"
          value={code}
          disabled={isDisabled}
          onChange={(event) => setCode(event.target.value)}
          helperText="לפחות 6 תווים: אותיות באנגלית, ספרות או מקף"
          inputProps={{ dir: "ltr", autoComplete: "off", maxLength: 50 }}
        />
        <Button type="submit" variant="contained" disabled={isDisabled || !isCodeChanged} sx={{ minHeight: 40 }}>שמירת הקוד</Button>
      </Box>

      <Typography variant="h6" component="h3" sx={{ marginTop: 4 }}>אתר הדגמה</Typography>
      <FormControlLabel
        control={
          <Switch
            checked={settings?.demoNotice === true}
            disabled={isDisabled}
            onChange={(event) => save({ demoNotice: event.target.checked }, event.target.checked ? "השורה מוצגת בחנות" : "השורה הוסתרה")}
          />
        }
        label='הצגת השורה "אתר הדגמה" בראש החנות'
      />
      <Typography variant="body2" color="text.secondary">
        כשהשורה מוצגת, גם החשבוניות מסומנות כהדגמה. מומלץ להשאיר אותה כל עוד לא מוכרים באמת.
      </Typography>

      <Typography variant="h6" component="h3" sx={{ marginTop: 4 }}>הכניסה שלי לניהול</Typography>
      <FormControlLabel
        control={<Switch checked={twoStepLogin} disabled={isSaving} onChange={(event) => changeTwoStep(event.target.checked)} />}
        label="אימות דו-שלבי: קישור במייל בכל דפדפן חדש"
      />

      <Typography role="status" color={message.isError ? "error" : "success.main"} sx={{ marginTop: 3, minHeight: 24 }}>
        {message.text}
      </Typography>
    </Box>
  );
};

export default StoreSettings;
