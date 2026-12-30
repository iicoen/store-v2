import React, { useMemo } from "react";
import { GlobalStyles } from "@mui/material";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { getStoreTheme, toCssVars } from "./themes";
import "../css/themes.css";

// MUI מניח שהאתר משמאל לימין. בלי זה הכותרת של שדה מופיעה בצד הלא נכון
const label = (x, y, scale = 1) => ({ transform: `translate(${x}px, ${y}px) scale(${scale})` });
const rtlFields = {
  MuiInputLabel: {
    styleOverrides: {
      root: { left: "auto", right: 0, transformOrigin: "top right" },
      outlined: {
        ...label(-14, 16),
        "&.MuiInputLabel-sizeSmall": label(-14, 9),
        "&.MuiInputLabel-shrink": label(-14, -9, 0.75),
      },
    },
  },
  MuiOutlinedInput: { styleOverrides: { notchedOutline: { textAlign: "right" } } },
};

const createMuiTheme = (vars) =>
  createTheme({
    palette: {
      primary: { main: vars.accent, contrastText: vars["on-accent"] },
      secondary: { main: vars.ink },
      error: { main: vars.danger },
      success: { main: vars.success },
      text: { primary: vars.ink, secondary: vars.muted },
      divider: vars.line,
    },
    typography: { fontFamily: vars.font, button: { textTransform: "none", fontWeight: 600 } },
    shape: { borderRadius: parseInt(vars.radius, 10) },
    components: rtlFields,
  });

// עוטף את האתר בעיצוב שנבחר. ה-CSS קורא את הערכים כמשתנים, למשל var(--accent)
const StoreTheme = ({ themeId, accentColor, children }) => {
  const { vars, fontUrl } = useMemo(() => getStoreTheme(themeId, accentColor), [themeId, accentColor]);
  const muiTheme = useMemo(() => createMuiTheme(vars), [vars]);

  return (
    <ThemeProvider theme={muiTheme}>
      <link rel="stylesheet" href={fontUrl} />
      <GlobalStyles styles={{ ":root": toCssVars(vars) }} />
      <div className="store-root" data-theme={themeId}>{children}</div>
    </ThemeProvider>
  );
};

export default StoreTheme;
