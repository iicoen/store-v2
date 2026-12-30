import apiUrl from "./config";
import storeStorage from "./storeStorage";

// מעבר למצב מנהל, אחרי כניסה רגילה לחנות. בדפדפן חדש השרת שולח קישור למייל, והכניסה תושלם ממנו.
// מחזיר null אם אפשר להמשיך לממשק הניהול, או הודעה להצגה
export const enterAdminMode = async () => {
  const response = await fetch(`${apiUrl}/api/admin/enter`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${storeStorage.getItem("token")}` },
    body: JSON.stringify({ deviceToken: storeStorage.getItem("adminDevice") }),
  });
  const data = await response.json();
  if (!data.token) return data.message || "שגיאה במעבר למצב מנהל";
  storeStorage.setItem("adminToken", data.token);
  return null;
};
