const mysql = require("mysql2");
const connectionSettings = require("./databaseSettings");

// Pool: מאגר חיבורים. כל בקשה מקבלת חיבור פנוי, ולכן לקוחות לא מפריעים זה לזה.
// כשחיבור נופל, ה-Pool פותח חדש במקומו.
const db = mysql.createPool({
  ...connectionSettings,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10, // מספר החיבורים המקסימלי
  queueLimit: 0, // כמה בקשות יכולות להמתין לחיבור (0 = ללא מגבלה)
});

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
