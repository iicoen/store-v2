import axios from "axios";
import apiUrl from "./config";
import storeStorage from "./storeStorage";

const CODE_KEY = "accessCode";
const LOCKED = 423;
export const LOCKED_EVENT = "store-locked";

export const getStoreCode = () => storeStorage.getItem(CODE_KEY);
export const saveStoreCode = (code) => (code ? storeStorage.setItem(CODE_KEY, code) : storeStorage.removeItem(CODE_KEY));

const isApi = (url) => String(url).startsWith(apiUrl);
const codeHeader = () => (getStoreCode() ? { "X-Store-Code": getStoreCode() } : {});
const reportLocked = (status) => {
  if (status === LOCKED) window.dispatchEvent(new Event(LOCKED_EVENT));
};

// מצרף את קוד החנות לכל פנייה לשרת, במקום אחד לכל המסכים
const originalFetch = window.fetch;
window.fetch = async (url, options = {}) => {
  if (!isApi(url)) return originalFetch(url, options);
  const response = await originalFetch(url, { ...options, headers: { ...options.headers, ...codeHeader() } });
  reportLocked(response.status);
  return response;
};
axios.interceptors.request.use((config) => {
  if (isApi(config.url)) Object.assign(config.headers, codeHeader());
  return config;
});
axios.interceptors.response.use(undefined, (error) => {
  reportLocked(error.response?.status);
  return Promise.reject(error);
});

// 200 = הקוד נכון, 423 = שגוי, 429 = יותר מדי ניסיונות
export const checkStoreCode = async () => (await window.fetch(`${apiUrl}/api/access`)).status;
