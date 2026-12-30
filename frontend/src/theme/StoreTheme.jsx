import React, { useMemo } from "react";
import { GlobalStyles } from "@mui/material";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { getStoreTheme } from "./themes";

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
const StoreTheme = ({ themeId, children }) => {
  const { vars, fontUrl } = getStoreTheme(themeId);
  const muiTheme = useMemo(() => createMuiTheme(vars), [vars]);
  const cssVars = Object.fromEntries(Object.entries(vars).map(([key, value]) => [`--${key}`, value]));

  return (
    <ThemeProvider theme={muiTheme}>
      <link rel="stylesheet" href={fontUrl} />
      <GlobalStyles styles={{ ":root": cssVars }} />
      {children}
    </ThemeProvider>
  );
};

export default StoreTheme;
