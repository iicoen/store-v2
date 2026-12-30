// מעדכן את מסד הנתונים: מריץ לפי הסדר את הקבצים ב-database/migrations שעדיין לא רצו.
// הרצה: npm run migrate
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const connectionSettings = require("../config/databaseSettings");

const MIGRATIONS_DIR = path.join(__dirname, "../../../database/migrations");
const CLOUD_SCHEMA = path.join(MIGRATIONS_DIR, "../cloud_schema.sql");
const FIRST_MIGRATION = "001_initial_schema.sql";
const INITIAL_TABLES = ["categories", "customers", "products", "users", "cartitems", "invoices", "invoiceitems", "passwordresets"];

// מסד שנבנה בעבר מ-schema.sql כבר מכיל את כל מה שבקובץ הראשון, ולכן רק מסמנים שהוא רץ
async function hasInitialSchema(connection) {
  const [tables] = await connection.query(
    "SELECT LOWER(TABLE_NAME) AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()"
  );
  const [triggers] = await connection.query(
    "SELECT 1 FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = 'update_users_identity'"
  );
  const found = INITIAL_TABLES.filter((table) => tables.some(({ name }) => name === table));
  if (found.length === 0) return false;
  if (found.length === INITIAL_TABLES.length && triggers.length > 0) return true;
  throw new Error("The database contains only part of the initial schema. Fix it, or start with an empty database.");
}

// TiDB, המסד בענן, לא מכיר טריגרים ולא מריץ את 002. לכן מסד ענן ריק נבנה בבת אחת מ-cloud_schema.sql,
// שזהה לתוצאה של כל העדכונים שרשומים בשורה הראשונה שלו. עדכונים חדשים יותר רצים אחריו כרגיל
async function buildCloudSchema(connection) {
  const sql = fs.readFileSync(CLOUD_SCHEMA, "utf8");
  const included = /^-- Includes: (.+)$/m.exec(sql)[1].trim().split(", ");
  await connection.query(sql);
  await connection.query("INSERT INTO schema_migrations (filename) VALUES ?", [included.map((file) => [file])]);
  return included;
}

const isTiDB = async (connection) => (await connection.query("SELECT VERSION() AS version"))[0][0].version.includes("TiDB");

// מחזיר את שמות הקבצים שרצו עכשיו
async function migrate() {
  const connection = await mysql.createConnection({
    ...connectionSettings,
    multipleStatements: true, // בכל קובץ יש כמה פקודות
  });

  try {
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        filename varchar(255) NOT NULL PRIMARY KEY,
        applied_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`
    );
    const markApplied = (file) => connection.query("INSERT INTO schema_migrations (filename) VALUES (?)", [file]);

    const [rows] = await connection.query("SELECT filename FROM schema_migrations");
    const applied = new Set(rows.map((row) => row.filename));
    if (!applied.has(FIRST_MIGRATION) && (await hasInitialSchema(connection))) {
      await markApplied(FIRST_MIGRATION);
      applied.add(FIRST_MIGRATION);
    }

    const built = applied.size === 0 && (await isTiDB(connection)) ? await buildCloudSchema(connection) : [];
    built.forEach((file) => applied.add(file));

    const pending = fs.readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql") && !applied.has(file)).sort();
    for (const file of pending) {
      try {
        await connection.query(fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
      } catch (error) {
        throw new Error(`${file} failed: ${error.message}`);
      }
      await markApplied(file);
    }
    return [...built, ...pending];
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  migrate()
    .then((files) => console.log(files.length ? `Database updated: ${files.join(", ")}` : "Database is already up to date"))
    .catch((error) => {
      console.error("Database update failed:", error.message || error.code);
      process.exitCode = 1;
    });
}

module.exports = { migrate, buildCloudSchema };
