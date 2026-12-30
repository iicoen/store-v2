import React, { useRef, useState } from "react";
import {
  Box, Button, Checkbox, FormControlLabel, Table, TableBody, TableCell, TableContainer,
  TableHead, TablePagination, TableRow, TableSortLabel, TextField, Typography,
} from "@mui/material";

const COLUMNS = [
  { key: "product_name", label: "מוצר" },
  { key: "category_name", label: "קטגוריה" },
  { key: "price", label: "מחיר", isNumber: true },
  { key: "quantity_in_stock", label: "מלאי", isNumber: true },
  { key: "recommended_quantity", label: "כמות מומלצת", isNumber: true },
];

const isLowStock = (product) => product.quantity_in_stock < product.recommended_quantity;

export function filterAndSort(products, { search, onlyLowStock, sortKey, isDescending }) {
  const text = search.trim().toLowerCase();
  const { isNumber } = COLUMNS.find((column) => column.key === sortKey);
  const compare = (a, b) =>
    isNumber ? Number(a[sortKey]) - Number(b[sortKey]) : (a[sortKey] || "").localeCompare(b[sortKey] || "", "he");
  return products
    .filter((product) => product.product_name.toLowerCase().includes(text) && (!onlyLowStock || isLowStock(product)))
    .sort((a, b) => (isDescending ? compare(b, a) : compare(a, b)));
}

// תא שלוחצים עליו כדי לערוך. Enter או יציאה מהשדה שומרים, Escape מבטל
const EditableCell = ({ label, value, display, step, onSave }) => {
  const [draft, setDraft] = useState(null); // null = לא בעריכה
  const [error, setError] = useState("");
  const isSaving = useRef(false); // Enter סוגר את השדה, וזה מפעיל גם את היציאה ממנו

  const close = () => {
    setDraft(null);
    setError("");
  };

  const save = async () => {
    if (draft === null || isSaving.current) return;
    if (draft.trim() !== "" && Number(draft) === Number(value)) return close();
    isSaving.current = true;
    try {
      await onSave(draft);
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      isSaving.current = false;
    }
  };

  if (draft === null) {
    return (
      <Button size="small" color="inherit" onClick={() => setDraft(String(value))} aria-label={`עריכת ${label}`}>
        {display}
      </Button>
    );
  }
  return (
    <TextField
      size="small"
      type="number"
      autoFocus
      value={draft}
      error={Boolean(error)}
      helperText={error}
      inputProps={{ min: 0, step, "aria-label": label }}
      onFocus={(event) => event.target.select()}
      onChange={(event) => { setDraft(event.target.value); setError(""); }}
      onBlur={() => (error ? close() : save())} // אחרי שגיאה, יציאה מהשדה מבטלת ולא מנסה שוב
      onKeyDown={(event) => {
        if (event.key === "Enter") save();
        if (event.key === "Escape") close();
      }}
      sx={{ width: 130 }}
    />
  );
};

const ProductTable = ({ products, categories, onEdit, onQuickSave }) => {
  const [search, setSearch] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [sortKey, setSortKey] = useState("product_name");
  const [isDescending, setIsDescending] = useState(false);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const categoryNames = new Map(categories.map((category) => [category.category_id, category.category_name]));
  const rows = filterAndSort(
    products.map((product) => ({ ...product, category_name: categoryNames.get(product.category_id) || "" })),
    { search, onlyLowStock, sortKey, isDescending }
  );
  // סינון יכול להשאיר פחות עמודים ממה שהיו
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / rowsPerPage) - 1));

  const sortBy = (key) => {
    setIsDescending(key === sortKey && !isDescending);
    setSortKey(key);
  };

  return (
    <>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, marginTop: 2 }}>
        <TextField size="small" label="חיפוש מוצר" value={search} onChange={(event) => setSearch(event.target.value)} />
        <FormControlLabel
          control={<Checkbox checked={onlyLowStock} onChange={(event) => setOnlyLowStock(event.target.checked)} />}
          label="רק מלאי נמוך"
        />
      </Box>

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              {COLUMNS.map(({ key, label }) => (
                <TableCell key={key} sx={{ textAlign: "start" }} sortDirection={key === sortKey && (isDescending ? "desc" : "asc")}>
                  <TableSortLabel active={key === sortKey} direction={isDescending ? "desc" : "asc"} onClick={() => sortBy(key)}>
                    {label}
                  </TableSortLabel>
                </TableCell>
              ))}
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.slice(currentPage * rowsPerPage, (currentPage + 1) * rowsPerPage).map((product) => (
              <TableRow key={product.product_id} hover>
                <TableCell sx={{ textAlign: "start" }}>{product.product_name}</TableCell>
                <TableCell sx={{ textAlign: "start" }}>{product.category_name}</TableCell>
                <TableCell sx={{ textAlign: "start" }}>
                  <EditableCell
                    label={`מחיר של ${product.product_name}`}
                    value={product.price}
                    display={`${product.price} ₪`}
                    step="0.01"
                    onSave={(value) => onQuickSave(product, { price: value })}
                  />
                </TableCell>
                <TableCell sx={{ textAlign: "start", color: isLowStock(product) ? "error.main" : "inherit" }}>
                  <EditableCell
                    label={`מלאי של ${product.product_name}`}
                    value={product.quantity_in_stock}
                    display={isLowStock(product) ? `${product.quantity_in_stock} (נמוך)` : product.quantity_in_stock}
                    step="1"
                    onSave={(value) =>
                      onQuickSave(product, { quantity_in_stock: value, expected_quantity: product.quantity_in_stock })
                    }
                  />
                </TableCell>
                <TableCell sx={{ textAlign: "start" }}>{product.recommended_quantity}</TableCell>
                <TableCell sx={{ textAlign: "end" }}>
                  <Button size="small" variant="outlined" onClick={() => onEdit(product)}>ערוך</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {rows.length === 0 && <Typography sx={{ padding: 2 }}>לא נמצאו מוצרים.</Typography>}
      <TablePagination
        component="div"
        count={rows.length}
        page={currentPage}
        rowsPerPage={rowsPerPage}
        rowsPerPageOptions={[25, 50, 100]}
        onPageChange={(event, nextPage) => setPage(nextPage)}
        onRowsPerPageChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(0); }}
        labelRowsPerPage="מוצרים בעמוד:"
        labelDisplayedRows={({ from, to, count }) => `${from} עד ${to} מתוך ${count}`}
        getItemAriaLabel={(type) => (type === "next" ? "לעמוד הבא" : "לעמוד הקודם")}
      />
    </>
  );
};

export default ProductTable;
