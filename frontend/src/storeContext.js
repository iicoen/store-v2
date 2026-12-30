import { createContext, useContext } from "react";

// פרטי החנות שהשרת מחזיר. השם שכאן מוצג רק עד שהם נטענים
export const StoreContext = createContext({ store_name: "החנות שלנו" });
export const useStore = () => useContext(StoreContext);
