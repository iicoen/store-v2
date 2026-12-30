import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";

// שאלה לפני פעולה שאי אפשר לבטל. המיקוד מתחיל בכפתור הבטוח
const ConfirmDialog = ({ open, title, text, confirmLabel, cancelLabel = "חזרה", onConfirm, onClose }) => (
  <Dialog open={open} onClose={onClose} dir="rtl" aria-labelledby="confirm-title" aria-describedby="confirm-text">
    <DialogTitle id="confirm-title">{title}</DialogTitle>
    <DialogContent><DialogContentText id="confirm-text">{text}</DialogContentText></DialogContent>
    <DialogActions sx={{ padding: 2, gap: 1 }}>
      <Button autoFocus sx={{ minHeight: 44 }} onClick={onClose}>{cancelLabel}</Button>
      <Button variant="contained" color="error" sx={{ minHeight: 44 }} onClick={onConfirm}>{confirmLabel}</Button>
    </DialogActions>
  </Dialog>
);

export default ConfirmDialog;
