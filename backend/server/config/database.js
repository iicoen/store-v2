const mysql = require("mysql2");
const connectionSettings = require("./databaseSettings");

const connectionLimit = Number(process.env.DB_CONNECTION_LIMIT) || 10; // מספר החיבורים המקסימלי

// Pool: מאגר חיבורים. כל בקשה מקבלת חיבור פנוי, ולכן לקוחות לא מפריעים זה לזה.
// כשחיבור נופל, ה-Pool פותח חדש במקומו.
const db = mysql.createPool({
  ...connectionSettings,
  waitForConnections: true,
  connectionLimit,
  // מסד בענן מנתק חיבור שלא היה בשימוש כמה דקות. סוגרים אותו קודם בעצמנו, אחרי דקה.
  // הספרייה סוגרת חיבורים ישנים רק כש-maxIdle קטן מ-connectionLimit
  maxIdle: connectionLimit - 1,
  idleTimeout: 60 * 1000,
  queueLimit: 0, // כמה בקשות יכולות להמתין לחיבור (0 = ללא מגבלה)
});

// גם המסד מדבר עם השרת ב-UTC, כמו שמוגדר ב-databaseSettings
db.on("connection", (connection) => connection.query("SET time_zone = '+00:00'"));

// כמה שאילתות שחייבות להצליח יחד: או שכולן נשמרות, או שאף אחת לא.
// הטרנזקציה תופסת חיבור אחד משלה עד הסוף.
async function withTransaction(work) {
  const connection = await db.promise().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try { await connection.rollback(); } catch (_) {}
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = db;
module.exports.withTransaction = withTransaction;
