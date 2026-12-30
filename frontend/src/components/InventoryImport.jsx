import React, { useState } from "react";
import axios from "axios";
import {
  Box, Button, FormControlLabel, Modal, Radio, RadioGroup,
  Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from "@mui/material";
import apiUrl, { storeSlug } from "../config.js";
import storeStorage from "../storeStorage";
import { downloadInventory, readInventoryFile } from "../inventoryFile";

const STATUS_LABELS = { new: "חדש", update: "עדכון", error: "שגיאה" };
const FIELD_LABELS = {
  product_name: "שם",
  category: "קטגוריה",
  price: "מחיר",
  quantity_in_stock: "מלאי",
  recommended_quantity: "כמות מומלצת",
};
const describeChange = ({ field, from, to }) =>
  from === null ? `${FIELD_LABELS[field]}: ${to}` : `${FIELD_LABELS[field]}: מ-${from} ל-${to}`;

// הורדת המלאי לקובץ, ועדכון שלו מקובץ עם תצוגה מקדימה לפני השמירה
const InventoryImport = ({ products, categories, onSaved }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState("set");
  const [rows, setRows] = useState(null);
  const [fileName, setFileName] = useState("");
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const send = (body) =>
    axios.post(`${apiUrl}/api/admin/products/import`, body, {
      headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` },
    });

  const reset = () => {
    setRows(null);
    setFileName("");
    setPlan(null);
    setError("");
    setMessage("");
  };

  const open = () => {
    reset();
    setMode("set");
    setIsOpen(true);
  };

  const preview = async (nextRows, nextMode) => {
    setIsLoading(true);
    setPlan(null);
    setError("");
    try {
      setPlan((await send({ rows: nextRows, mode: nextMode })).data);
    } catch (err) {
      setError(err.response?.data?.message || "שגיאה בבדיקת הקובץ. נסה שוב.");
    } finally {
      setIsLoading(false);
    }
  };

  const chooseFile = async (event) => {
    const file = event.target.files[0];
    event.target.value = ""; // מאפשר לבחור שוב את אותו קובץ אחרי תיקון
    if (!file) return;
    reset();
    setFileName(file.name);
    try {
      const nextRows = await readInventoryFile(file);
      setRows(nextRows);
      await preview(nextRows, mode);
    } catch (err) {
      setError(err.message);
    }
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    if (rows) preview(rows, nextMode);
  };

  const save = async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await send({ rows, mode, planId: plan.planId });
      reset();
      setMessage(response.data.message);
      onSaved();
    } catch (err) {
      // המלאי השתנה מאז התצוגה: השרת מחזיר תצוגה חדשה לאישור
      if (err.response?.data?.plan) setPlan(err.response.data.plan);
      setError(err.response?.data?.message || "שגיאה בשמירה. נסה שוב.");
    } finally {
      setIsLoading(false);
    }
  };

  const download = async () => {
    try {
      await downloadInventory(products, categories, storeSlug);
    } catch (err) {
      console.error("Creating the Excel file failed:", err);
      alert("שגיאה ביצירת הקובץ");
    }
  };

  const changeCount = plan ? plan.counts.new + plan.counts.update : 0;

  return (
    <>
      <Button variant="outlined" onClick={open} sx={{ marginBottom: "20px", marginInlineStart: 1 }}>
        עדכון מלאי מקובץ
      </Button>
      <Button variant="outlined" onClick={download} sx={{ marginBottom: "20px", marginInlineStart: 1 }}>
        הורדת המלאי ל-Excel
      </Button>

      <Modal open={isOpen} onClose={() => setIsOpen(false)}>
        <Box
          dir="rtl"
          sx={{
            background: "white", padding: "20px", margin: "5vh auto", width: "min(92%, 900px)",
            maxHeight: "90vh", overflowY: "auto", borderRadius: "8px", boxSizing: "border-box",
          }}
        >
          <Typography variant="h5" gutterBottom>עדכון מלאי מקובץ</Typography>
          <Typography gutterBottom>
            קובץ xlsx או csv עם העמודות "שם מוצר" או "מספר מוצר", ועוד לפחות אחת מהעמודות: כמות, מחיר, קטגוריה, כמות מומלצת.
            תא ריק לא משנה את הערך הקיים.
          </Typography>

          <RadioGroup value={mode} onChange={(event) => changeMode(event.target.value)}>
            <FormControlLabel value="set" control={<Radio disabled={isLoading} />} label="ספירת מלאי: הכמות בקובץ מחליפה את המלאי" />
            <FormControlLabel value="add" control={<Radio disabled={isLoading} />} label="סחורה שהגיעה: הכמות בקובץ מתווספת למלאי" />
          </RadioGroup>

          <Button variant="contained" component="label" disabled={isLoading} sx={{ marginTop: 1 }}>
            בחירת קובץ
            <input type="file" accept=".xlsx,.csv" hidden onChange={chooseFile} />
          </Button>
          {fileName && <Typography component="span" sx={{ marginInlineStart: 1 }}>{fileName}</Typography>}

          {isLoading && <Typography sx={{ marginTop: 2 }}>בודק...</Typography>}
          {error && <Typography color="error" sx={{ marginTop: 2 }}>{error}</Typography>}
          {message && <Typography color="green" sx={{ marginTop: 2 }}>{message}</Typography>}

          {plan && (
            <>
              <Typography sx={{ marginTop: 2 }}>
                {plan.counts.update} מוצרים יתעדכנו, {plan.counts.new} חדשים, {plan.counts.same} בלי שינוי.
                {plan.counts.error > 0 && ` ${plan.counts.error} שורות עם שגיאה לא יישמרו.`}
              </Typography>
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {["שורה", "מוצר", "מצב", "מה ישתנה"].map((title) => <TableCell key={title} align="right">{title}</TableCell>)}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {plan.items.filter((item) => item.status !== "same").map((item, index) => (
                      <TableRow key={index}>
                        <TableCell align="right">{item.row}</TableCell>
                        <TableCell align="right">{item.product_name}</TableCell>
                        <TableCell align="right">{STATUS_LABELS[item.status]}</TableCell>
                        <TableCell align="right" sx={{ color: item.status === "error" ? "error.main" : "inherit" }}>
                          {item.message || item.changes.map(describeChange).join(", ")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </>
          )}

          <Box sx={{ marginTop: 2 }}>
            {plan && (
              <Button variant="contained" onClick={save} disabled={isLoading || changeCount === 0}>
                שמירת {changeCount} שינויים
              </Button>
            )}
            <Button onClick={() => setIsOpen(false)} sx={{ marginInlineStart: 1 }}>סגירה</Button>
          </Box>
        </Box>
      </Modal>
    </>
  );
};

export default InventoryImport;
