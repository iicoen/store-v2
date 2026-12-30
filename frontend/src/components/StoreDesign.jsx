import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Box, Button, Typography } from "@mui/material";
import SiteHeader from "./SiteHeader";
import ProductList from "./ProductList";
import apiUrl from "../config.js";
import storeStorage from "../storeStorage";
import { StoreContext, useStore } from "../storeContext";
import { DEFAULT_THEME, THEMES, getStoreTheme, toCssVars } from "../theme/themes";
import { readLogo } from "../logoFile";
import "../css/design.css";

const COLORS = [
  ["#0050d8", "כחול"], ["#00707a", "טורקיז"], ["#1a6b35", "ירוק"], ["#b3261e", "אדום"],
  ["#c2410c", "כתום"], ["#a3204a", "ורוד כהה"], ["#6b3fa0", "סגול"], ["#111418", "שחור"],
];

// מוצגים בתצוגה המקדימה כל עוד אין בחנות שלושה מוצרים
const SAMPLES = [
  { product_id: "s1", product_name: "מנורת שולחן", description: "מוצר לדוגמה", price: 129, quantity_in_stock: 30 },
  { product_id: "s2", product_name: "אוזניות אלחוטיות", description: "מוצר לדוגמה", price: 199, quantity_in_stock: 4 },
  { product_id: "s3", product_name: "בקבוק ספורט", description: "מוצר לדוגמה", price: 49, quantity_in_stock: 50 },
];

// נראה כמו החנות אבל לא לחיץ. אותם רכיבים ואותו CSS של החנות עצמה
const Preview = ({ store, products }) => {
  const { vars } = getStoreTheme(store.theme, store.accent_color);
  return (
    <StoreContext.Provider value={store}>
      <div className="store-root design-preview" data-theme={store.theme} style={toCssVars(vars)} inert="" aria-hidden="true">
        <SiteHeader><span className="link">ההזמנות שלי</span></SiteHeader>
        <div className="design-preview-body">
          <p className="page-heading">כל המוצרים</p>
          <div className="chips">
            <span className="chip" aria-pressed="true">כל המוצרים</span>
            <span className="chip">לבית</span>
          </div>
          <ProductList products={products} quantityInCart={() => 0} onAdd={() => {}} />
          <span className="btn btn-main">להזמנה</span>
        </div>
      </div>
    </StoreContext.Provider>
  );
};

// draft: שינויים שעוד לא נשמרו, או null. הוא נשמר בממשק הניהול, ולכן לא נעלם במעבר בין מסכים.
// draft.logo: תמונה חדשה, null אם הלוגו הוסר, ולא קיים אם הלוגו לא השתנה
const StoreDesign = ({ draft, onDraftChange }) => {
  const store = useStore();
  const [products, setProducts] = useState(SAMPLES);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState({ text: "", isError: false });
  const fileInput = useRef(null);

  const saved = useMemo(
    () => ({ theme: Object.hasOwn(THEMES, store.theme || "") ? store.theme : DEFAULT_THEME, accent_color: store.accent_color || null }),
    [store.theme, store.accent_color]
  );
  const design = draft || saved;
  const { vars } = getStoreTheme(design.theme, design.accent_color);
  const hasLogo = design.logo === undefined ? Boolean(store.logo_version) : design.logo !== null;
  const previewStore = {
    ...store,
    ...design,
    logo_version: design.logo === null ? null : store.logo_version,
    logo_preview: design.logo,
  };

  useEffect(() => {
    axios.get(`${apiUrl}/api/products`)
      .then(({ data }) => { if (data.length >= 3) setProducts(data.slice(0, 3)); })
      .catch(() => {}); // נשארים מוצרים לדוגמה
  }, []);

  // מתחילים מהטיוטה העדכנית, כי אפשר לשנות צבע בזמן שהלוגו עוד נטען
  const change = (changes) => {
    onDraftChange((current) => {
      const next = { ...(current || saved), ...changes };
      if (next.logo === null && !store.logo_version) delete next.logo; // הוסר לוגו שעוד לא נשמר
      const isSame = next.theme === saved.theme && next.accent_color === saved.accent_color && next.logo === undefined;
      return isSame ? null : next;
    });
    setMessage({ text: "", isError: false });
  };

  const chooseLogo = async (event) => {
    const [file] = event.target.files;
    event.target.value = ""; // כדי שאפשר יהיה לבחור שוב את אותו קובץ
    if (!file) return;
    try {
      change({ logo: await readLogo(file) });
    } catch (error) {
      setMessage({ text: error.message, isError: true });
    }
  };

  const save = async () => {
    setIsSaving(true);
    try {
      const { data } = await axios.put(
        `${apiUrl}/api/admin/design`,
        { theme: design.theme, accentColor: design.accent_color, logo: design.logo && design.logo.split(",")[1] },
        { headers: { Authorization: `Bearer ${storeStorage.getItem("adminToken")}` } }
      );
      store.updateStore(data);
      onDraftChange(null);
      setMessage({ text: "העיצוב נשמר ומוצג בחנות", isError: false });
    } catch (error) {
      setMessage({ text: error.response?.data?.message || "העיצוב לא נשמר. נסה שוב.", isError: true });
    }
    setIsSaving(false);
  };

  const isCustom = design.accent_color !== null && !COLORS.some(([color]) => color === design.accent_color);

  return (
    <Box sx={{ padding: "10px" }}>
      {Object.entries(THEMES).map(([id, theme]) => <link key={id} rel="stylesheet" href={theme.fontUrl} />)}
      <Typography variant="h5" gutterBottom>עיצוב החנות</Typography>
      <div className="design">
        <div className="design-options">
          <fieldset className="design-group" disabled={isSaving}>
            <legend>עיצוב</legend>
            {Object.entries(THEMES).map(([id, theme]) => (
              <label className="design-theme" key={id}>
                <input type="radio" name="theme" checked={design.theme === id} onChange={() => change({ theme: id })} />
                <span>
                  <strong style={{ fontFamily: theme.vars["heading-font"] }}>{theme.name}</strong>
                  <small>{theme.description}</small>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="design-group" disabled={isSaving}>
            <legend>צבע ראשי</legend>
            <div className="design-colors">
              <label className="design-color design-color-default">
                <input type="radio" name="color" checked={design.accent_color === null} onChange={() => change({ accent_color: null })} />
                <i style={{ background: THEMES[design.theme].vars.accent }} />
                של העיצוב
              </label>
              {COLORS.map(([color, name]) => (
                <label className="design-color" key={color} title={name}>
                  <input type="radio" name="color" aria-label={name} checked={design.accent_color === color} onChange={() => change({ accent_color: color })} />
                  <i style={{ background: color }} />
                </label>
              ))}
            </div>
            <label className="design-custom">
              <input type="color" value={vars.accent} onChange={(event) => change({ accent_color: event.target.value })} />
              {isCustom ? <>צבע אחר: <span dir="ltr">{design.accent_color}</span></> : "צבע אחר"}
            </label>
            {vars["accent-text"] !== vars.accent && (
              <p className="design-hint">הצבע בהיר, ולכן כיתוב בצבע הזה יוצג כהה יותר כדי שיהיה קריא.</p>
            )}
          </fieldset>

          <fieldset className="design-group" disabled={isSaving}>
            <legend>לוגו</legend>
            <p className="design-hint">הלוגו מחליף את שם החנות בראש הדף. PNG, JPG או WebP. הוא מוקטן לבד.</p>
            <input ref={fileInput} type="file" hidden aria-label="קובץ לוגו" accept="image/png,image/jpeg,image/webp" onChange={chooseLogo} />
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              <Button variant="outlined" sx={{ minHeight: 44 }} onClick={() => fileInput.current.click()}>{hasLogo ? "החלפת הלוגו" : "בחירת לוגו"}</Button>
              {hasLogo && <Button color="error" sx={{ minHeight: 44 }} onClick={() => change({ logo: null })}>הסרת הלוגו</Button>}
            </Box>
          </fieldset>
        </div>

        <section className="design-result" aria-label="תצוגה מקדימה">
          <h3>תצוגה מקדימה</h3>
          <Preview store={previewStore} products={products} />
        </section>
      </div>

      <div className="design-save">
        <Button variant="contained" sx={{ minHeight: 44 }} disabled={!draft || isSaving} onClick={save}>{isSaving ? "שומר..." : "שמירת העיצוב"}</Button>
        {draft && <Button sx={{ minHeight: 44 }} disabled={isSaving} onClick={() => { onDraftChange(null); setMessage({ text: "", isError: false }); }}>ביטול השינויים</Button>}
        <Typography role="status" color={message.isError ? "error" : draft ? "text.secondary" : "success.main"}>
          {message.text || (draft ? "יש שינויים שלא נשמרו" : "")}
        </Typography>
      </div>
    </Box>
  );
};

export default StoreDesign;
