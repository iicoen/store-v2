import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  Box, Button, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import apiUrl from "../config.js";
import storeStorage from "../storeStorage";

const authHeaders = () => ({ Authorization: `Bearer ${storeStorage.getItem("adminToken")}` });
const nameInputProps = { maxLength: 50 };

const CategoryManagement = () => {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState(null); // הקטגוריה שמשנים לה שם: { id, name }
  const [message, setMessage] = useState({ text: "", isError: false });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [categoryList, productList] = await Promise.all([
        axios.get(`${apiUrl}/api/categories`),
        axios.get(`${apiUrl}/api/products`),
      ]);
      setCategories(categoryList.data);
      setProducts(productList.data);
      setIsLoading(false);
    } catch (error) {
      setMessage({ text: "שגיאה בטעינת הקטגוריות", isError: true });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // שולח שינוי לשרת, מציג את התוצאה וטוען את הרשימה מחדש
  const save = async (request, successText) => {
    setIsSaving(true);
    let isSaved = false;
    try {
      await request();
      isSaved = true;
      setMessage({ text: successText, isError: false });
    } catch (error) {
      setMessage({ text: error.response?.data?.message || "שגיאה בשמירה. נסה שוב.", isError: true });
    }
    await load();
    setIsSaving(false);
    return isSaved;
  };

  const addCategory = async (event) => {
    event.preventDefault();
    const isSaved = await save(
      () => axios.post(`${apiUrl}/api/admin/categories`, { category_name: newName }, { headers: authHeaders() }),
      "הקטגוריה נוספה"
    );
    if (isSaved) setNewName("");
  };

  const renameCategory = async (event) => {
    event.preventDefault();
    const isSaved = await save(
      () => axios.put(`${apiUrl}/api/admin/categories/${editing.id}`, { category_name: editing.name }, { headers: authHeaders() }),
      "השם עודכן"
    );
    if (isSaved) setEditing(null);
  };

  const deleteCategory = (category, count) => {
    const effect = count > 0 ? ` מספר המוצרים שיישארו בלי קטגוריה: ${count}. המוצרים עצמם לא יימחקו.` : "";
    if (!window.confirm(`למחוק את הקטגוריה "${category.category_name}"?${effect}`)) return;
    // המספר שהוצג נשלח לשרת, כדי שלא יושפעו מוצרים שהמנהל לא ידע עליהם
    save(
      () => axios.delete(`${apiUrl}/api/admin/categories/${category.category_id}`, {
        headers: authHeaders(),
        data: { expected_products: count },
      }),
      "הקטגוריה נמחקה"
    );
  };

  return (
    <div style={{ padding: "10px" }}>
      <Typography variant="h5" gutterBottom>ניהול קטגוריות</Typography>

      <Box component="form" onSubmit={addCategory} sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, marginY: 2 }}>
        <TextField
          size="small"
          label="קטגוריה חדשה"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          inputProps={nameInputProps}
        />
        <Button type="submit" variant="contained" disabled={isSaving || !newName.trim()}>הוספה</Button>
      </Box>

      {message.text && (
        <Typography role="status" color={message.isError ? "error" : "success.main"}>{message.text}</Typography>
      )}
      {!isLoading && categories.length === 0 && <Typography>עדיין אין קטגוריות.</Typography>}

      {categories.length > 0 && (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ textAlign: "start" }}>קטגוריה</TableCell>
                <TableCell sx={{ textAlign: "start" }}>מוצרים</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {categories.map((category) => {
                const id = category.category_id;
                const count = products.filter((product) => product.category_id === id).length;
                const isEditing = editing?.id === id;
                return (
                  <TableRow key={id} hover>
                    <TableCell sx={{ textAlign: "start" }}>
                      {isEditing ? (
                        <Box component="form" onSubmit={renameCategory} sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                          <TextField
                            size="small"
                            autoFocus
                            value={editing.name}
                            onChange={(event) => setEditing({ id, name: event.target.value })}
                            onKeyDown={(event) => { if (event.key === "Escape") setEditing(null); }}
                            inputProps={{ ...nameInputProps, "aria-label": `שם חדש ל${category.category_name}` }}
                          />
                          <Button type="submit" size="small" disabled={isSaving || !editing.name.trim()}>שמירה</Button>
                          <Button size="small" color="inherit" onClick={() => setEditing(null)}>ביטול</Button>
                        </Box>
                      ) : category.category_name}
                    </TableCell>
                    <TableCell sx={{ textAlign: "start" }}>{count}</TableCell>
                    <TableCell sx={{ textAlign: "end", whiteSpace: "nowrap" }}>
                      {!isEditing && (
                        <>
                          <Button size="small" disabled={isSaving} onClick={() => setEditing({ id, name: category.category_name })}>
                            שינוי שם
                          </Button>
                          <Button size="small" color="error" disabled={isSaving} onClick={() => deleteCategory(category, count)}>
                            מחיקה
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
};

export default CategoryManagement;
