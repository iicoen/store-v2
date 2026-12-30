// עיצובי החנות. עיצוב הוא רק ערכים: צבעים, גופן ופינות.
// המסכים משתמשים בערכים האלה ולא בצבעים קבועים, ולכן עיצוב נוסף הוא רשומה נוספת כאן
export const DEFAULT_THEME = "clean";

export const THEMES = {
  clean: {
    name: "נקי ומהיר",
    fontUrl: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Hebrew:wght@400;600;700&display=swap",
    vars: {
      font: "'IBM Plex Sans Hebrew', Arial, sans-serif",
      page: "#ffffff", // רקע הדף
      panel: "#f1f3f5", // רקע הסל והתמונות
      ink: "#111418",
      muted: "#5a626c",
      line: "#dfe3e7",
      border: "#8b949e", // מסגרת של שדות
      accent: "#0050d8",
      "on-accent": "#ffffff",
      danger: "#b3261e",
      success: "#1a6b35",
      radius: "10px",
    },
  },
};

export const getStoreTheme = (id) => THEMES[id] || THEMES[DEFAULT_THEME];
