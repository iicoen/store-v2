// שם החנות הוא החלק הראשון בכתובת: domain.com/store-name
export const storeSlug = window.location.pathname.split("/")[1].toLowerCase();

// כל הבקשות לשרת נשלחות לחנות הזו
const apiUrl = `${process.env.REACT_APP_API_URL}/stores/${encodeURIComponent(storeSlug)}`;

export default apiUrl;
