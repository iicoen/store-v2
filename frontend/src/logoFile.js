const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_WIDTH = 480;
const MAX_HEIGHT = 160;
const MAX_LENGTH = 270 * 1024; // 200KB, הגבול של השרת, אחרי המרה לטקסט

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// מקטין את התמונה בדפדפן ומחזיר אותה כטקסט. הרקע השקוף נשמר, והמיקום שבקובץ המקורי לא עובר
export async function readLogo(file) {
  if (!TYPES.includes(file.type)) throw new Error("אפשר להעלות תמונה מסוג PNG, JPG או WebP");
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error("אי אפשר לקרוא את התמונה. נסה קובץ אחר.");
  }
  const scale = Math.min(1, MAX_WIDTH / image.width, MAX_HEIGHT / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // דפדפן שלא יוצר WebP מחזיר PNG
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.92));
  const url = blob ? await toDataUrl(blob) : "";
  if (!url || url.length > MAX_LENGTH) throw new Error("הלוגו גדול מדי. נסה תמונה פשוטה יותר.");
  return url;
}
