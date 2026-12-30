// קריאה ויצירה של קובצי מלאי. הספריות של Excel נטענות רק כשצריך, כדי לא להכביד על הלקוחות

export const MAX_ROWS = 2000;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

// הכותרת הראשונה היא זו שנכתבת בקובץ שמורידים. השאר מתקבלות גם הן בהעלאה
const COLUMNS = [
  { key: "product_id", titles: ["מספר מוצר", "מזהה", "product_id", "id"] },
  { key: "product_name", titles: ["שם מוצר", "שם המוצר", "מוצר", "שם", "product_name", "name", "product"] },
  { key: "category", titles: ["קטגוריה", "category"] },
  { key: "price", titles: ["מחיר", "price"] },
  { key: "quantity", titles: ["כמות במלאי", "כמות", "מלאי", "quantity", "quantity_in_stock", "stock"] },
  { key: "recommended_quantity", titles: ["כמות מומלצת", "recommended_quantity"] },
];

const cleanTitle = (value) =>
  String(value ?? "").replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const isEmpty = (value) => value === null || value === undefined || String(value).trim() === "";

// מפרק CSV, כולל שדות במירכאות. המפריד נקבע לפי השורה הראשונה
export function parseCsv(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delimiter = [",", ";", "\t"].reduce((best, candidate) =>
    firstLine.split(candidate).length > firstLine.split(best).length ? candidate : best
  );
  const rows = [];
  let row = [];
  let field = "";
  let isQuoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (isQuoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else isQuoted = false;
    } else if (char === '"' && field === "") {
      isQuoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) rows.push([...row, field.replace(/\r$/, "")]);
  return rows;
}

// Excel בעברית שומר לפעמים CSV בקידוד הישן windows-1255
export function decodeCsv(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1255").decode(bytes);
  }
}

// הופך את הגיליון לשורות עם שמות שדות. לפני הכותרות יכולות להיות שורות אחרות, כמו שם הספק
export function rowsFromSheet(sheet) {
  let fields = [];
  const headerIndex = sheet.slice(0, 20).findIndex((cells) => {
    const titles = cells.map(cleanTitle);
    fields = COLUMNS.map(({ key, titles: names }) => ({ key, index: titles.findIndex((title) => names.includes(title)) }))
      .filter(({ index }) => index !== -1);
    return fields.length >= 2 && fields.some(({ key }) => key === "product_id" || key === "product_name");
  });
  if (headerIndex === -1) {
    throw new Error('לא נמצאה שורת כותרות. צריך עמודה "שם מוצר" או "מספר מוצר", ועוד עמודה כמו "כמות" או "מחיר".');
  }

  const rows = [];
  sheet.slice(headerIndex + 1).forEach((cells, index) => {
    const row = {};
    fields.forEach(({ key, index: column }) => {
      if (!isEmpty(cells[column])) row[key] = cells[column];
    });
    if (Object.keys(row).length > 0) rows.push({ row: headerIndex + index + 2, ...row });
  });
  if (rows.length === 0) throw new Error("אין בקובץ שורות מתחת לכותרות.");
  if (rows.length > MAX_ROWS) throw new Error(`אפשר לעדכן עד ${MAX_ROWS} שורות בקובץ אחד.`);
  return rows;
}

export async function readInventoryFile(file) {
  if (file.size > MAX_FILE_SIZE) throw new Error("הקובץ גדול מדי. הגודל המרבי הוא 5MB.");
  const extension = file.name.split(".").pop().toLowerCase();
  if (extension === "csv") return rowsFromSheet(parseCsv(decodeCsv(await file.arrayBuffer())));
  if (extension !== "xlsx") throw new Error("אפשר להעלות קובץ xlsx או csv. קובץ xls ישן אפשר לשמור מחדש ב-Excel כ-xlsx.");

  const { readSheet } = await import("read-excel-file/browser");
  let sheet;
  try {
    sheet = await readSheet(file);
  } catch (error) {
    console.error("Reading the Excel file failed:", error);
    throw new Error("לא הצלחנו לקרוא את הקובץ. ודא שהוא נשמר כ-xlsx ושאינו מוגן בסיסמה.");
  }
  return rowsFromSheet(sheet);
}

// מוריד את המלאי הנוכחי, בפורמט שאפשר לערוך ולהעלות בחזרה
export async function downloadInventory(products, categories, storeSlug) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const categoryNames = new Map(categories.map((category) => [category.category_id, category.category_name]));
  const text = (value) => (value ? { value: String(value), type: String } : null);
  const number = (value) => ({ value: Number(value) || 0, type: Number });
  const data = [
    COLUMNS.map(({ titles }) => ({ value: titles[0], fontWeight: "bold" })),
    ...products.map((product) => [
      number(product.product_id),
      text(product.product_name),
      text(categoryNames.get(product.category_id)),
      number(product.price),
      number(product.quantity_in_stock),
      number(product.recommended_quantity),
    ]),
  ];
  const columns = [12, 32, 18, 12, 14, 14].map((width) => ({ width }));
  const date = new Date().toISOString().slice(0, 10);
  await writeExcelFile(data, { columns, rightToLeft: true, stickyRowsCount: 1 }).toFile(`inventory-${storeSlug}-${date}.xlsx`);
}
