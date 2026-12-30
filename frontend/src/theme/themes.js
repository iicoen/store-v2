// עיצובי החנות. עיצוב הוא ערכים (צבעים, גופן ופינות), ותוספות קטנות ב-css/themes.css.
// המסכים משתמשים בערכים האלה ולא בצבעים קבועים.
// עיצוב חדש נוסף כאן, וגם ברשימה שב-backend/server/utils/storeDesign.js
export const DEFAULT_THEME = "clean";

const googleFont = (families) => `https://fonts.googleapis.com/css2?${families}&display=swap`;

export const THEMES = {
  clean: {
    name: "נקי ומהיר",
    description: "הרבה מוצרים במסך, בלי הסחות",
    fontUrl: googleFont("family=IBM+Plex+Sans+Hebrew:wght@400;600;700"),
    vars: {
      font: "'IBM Plex Sans Hebrew', Arial, sans-serif",
      "heading-font": "'IBM Plex Sans Hebrew', Arial, sans-serif",
      page: "#ffffff", // רקע הדף
      panel: "#f1f3f5", // רקע הסל והתמונות
      ink: "#111418",
      muted: "#5a626c",
      line: "#dfe3e7",
      border: "#8b949e", // מסגרת של שדות
      accent: "#0050d8",
      danger: "#b3261e",
      success: "#1a6b35",
      radius: "10px",
    },
  },
  colorful: {
    name: "צבעוני",
    description: "משבצות צבע גדולות ואווירה שמחה",
    fontUrl: googleFont("family=Rubik:wght@400;600;700;900"),
    vars: {
      font: "Rubik, Arial, sans-serif",
      "heading-font": "Rubik, Arial, sans-serif",
      page: "#ffffff",
      panel: "#fff6d1",
      ink: "#17132e",
      muted: "#555069",
      line: "#d9d4e6",
      border: "#17132e",
      accent: "#2746e0",
      danger: "#b3261e",
      success: "#1a6b35",
      radius: "0px",
    },
  },
  homely: {
    name: "ביתי",
    description: "רך וחם, עם תמונות מעוגלות",
    fontUrl: googleFont("family=Assistant:wght@400;600;700&family=Frank+Ruhl+Libre:wght@700"),
    vars: {
      font: "Assistant, Arial, sans-serif",
      "heading-font": "'Frank Ruhl Libre', Georgia, serif",
      page: "#ffffff",
      panel: "#fbeff3",
      ink: "#431229",
      muted: "#6d4556",
      line: "#ecd3dc",
      border: "#9c7484",
      accent: "#431229",
      danger: "#a3204a",
      success: "#1a6b35",
      radius: "14px",
    },
  },
};

const toRgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const toHex = (rgb) => `#${rgb.map((part) => Math.floor(part).toString(16).padStart(2, "0")).join("")}`;
const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// יחס הניגודיות בין שני צבעים. טקסט רגיל צריך לפחות 4.5
export const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
const READABLE = 4.5;

// מכהה את הצבע עד שהוא קריא על כל הרקעים
const darkenFor = (color, backgrounds) =>
  backgrounds.every((background) => contrast(color, background) >= READABLE)
    ? color
    : darkenFor(toHex(toRgb(color).map((part) => part * 0.92)), backgrounds);

// המנהל יכול לבחור כל צבע, ולכן צבעי הטקסט מחושבים ממנו כך שתמיד יהיו קריאים:
// on-accent הוא טקסט על רקע הצבע, ו-accent-text הוא הצבע עצמו, כהה יותר אם צריך
export const getStoreTheme = (id, accentColor) => {
  const theme = Object.hasOwn(THEMES, id) ? THEMES[id] : THEMES[DEFAULT_THEME];
  const accent = accentColor || theme.vars.accent;
  return {
    ...theme,
    vars: {
      ...theme.vars,
      accent,
      "accent-text": darkenFor(accent, [theme.vars.page, theme.vars.panel]),
      "on-accent": contrast(accent, "#ffffff") >= READABLE ? "#ffffff" : "#000000",
    },
  };
};

export const toCssVars = (vars) => Object.fromEntries(Object.entries(vars).map(([key, value]) => [`--${key}`, value]));
