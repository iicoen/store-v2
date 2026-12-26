// פרטי החיבור למסד. משמשים את השרת ואת scripts/migrate.js
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../process.env") });

// MySQL 8 מצפין את סיסמת המסד במפתח שהשרת שלו שולח. מאשרים לקבל את המפתח
// רק כשהמסד באותו מחשב, כי ברשת מישהו באמצע יכול להחליף אותו.
const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(process.env.DB_HOST || "localhost");

module.exports = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  allowPublicKeyRetrieval: isLocalDatabase,
};
