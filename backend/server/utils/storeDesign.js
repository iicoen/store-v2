const crypto = require("crypto");

// אותם שמות כמו ב-frontend/src/theme/themes.js
const THEMES = ["clean", "colorful", "homely"];
const MAX_LOGO_BYTES = 200 * 1024;

// הסוג נקבע לפי תחילת הקובץ ולא לפי מה שנשלח. SVG לא מתקבל, כי הוא יכול להכיל קוד
function imageType(file) {
  if (file.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (file.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "image/jpeg";
  if (file.toString("latin1", 0, 4) === "RIFF" && file.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

// מחזיר את העמודות לשמירה, או הודעת שגיאה.
// logo: תמונה ב-base64 מחליפה את הלוגו, null מוחק אותו, ובלי השדה הוא נשאר
function readDesign({ theme, accentColor, logo }) {
  if (!THEMES.includes(theme)) return { error: "העיצוב לא נמצא" };
  if (accentColor !== null && !(typeof accentColor === "string" && /^#[0-9a-f]{6}$/i.test(accentColor))) {
    return { error: "הצבע אינו תקין" };
  }
  const values = { theme, accent_color: accentColor && accentColor.toLowerCase() };
  if (logo === undefined) return { values };
  if (logo === null) return { values: { ...values, logo: null, logo_type: null, logo_version: null } };

  const file = Buffer.from(typeof logo === "string" ? logo : "", "base64");
  const type = imageType(file);
  if (!type) return { error: "הלוגו צריך להיות תמונה מסוג PNG, JPG או WebP" };
  if (file.length > MAX_LOGO_BYTES) return { error: "הלוגו גדול מדי" };
  const logo_version = crypto.createHash("sha256").update(file).digest("hex").slice(0, 16);
  return { values: { ...values, logo: file, logo_type: type, logo_version } };
}

module.exports = { MAX_LOGO_BYTES, readDesign };
