import { storeSlug } from "./config";

// כל החנויות נמצאות באותו אתר וחולקות את אותו localStorage.
// שם החנות נוסף לכל מפתח, כדי שכניסה לחנות אחת לא תדרוס כניסה לחנות אחרת
export const keyOf = (key) => `${storeSlug}:${key}`;

const storeStorage = {
  getItem: (key) => localStorage.getItem(keyOf(key)),
  setItem: (key, value) => localStorage.setItem(keyOf(key), value),
  removeItem: (key) => localStorage.removeItem(keyOf(key)),
};

export default storeStorage;
