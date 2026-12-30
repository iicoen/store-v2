// שולח את המיילים של חנות גרסה 2. רץ בחשבון Google של הבעלים, עם הרשאת שליחה בלבד.
// הוא לא יכול לקרוא את התיבה. בלי המפתח הנכון הוא לא שולח דבר.
var SENDER = "החנות שלנו";
var MAX_HTML = 20000;
var MAX_PDF_BASE64 = 2000000; // בערך 1.5MB

// להריץ פעם אחת. יוצר מפתח ומציג אותו ביומן, כדי להעתיק להגדרות השרת
function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty("MAIL_KEY")) p.setProperty("MAIL_KEY", (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""));
  console.log("MAIL_KEY: " + p.getProperty("MAIL_KEY"));
  console.log("נשארו היום: " + MailApp.getRemainingDailyQuota() + " מיילים");
}

// נמען אחד, וקובץ PDF אחד לכל היותר, כדי שמפתח שנחשף לא ישמש לדיוור
function isAllowed(d) {
  var files = d.attachments || [];
  return typeof d.to === "string" && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(d.to) &&
    typeof d.subject === "string" && d.subject.length < 200 &&
    typeof d.text === "string" && d.text.length < 10000 &&
    typeof d.html === "string" && d.html.length < MAX_HTML &&
    files.length <= 1 && files.every(function (f) {
      return /^[\w-]+\.pdf$/.test(f.filename) && typeof f.base64 === "string" && f.base64.length < MAX_PDF_BASE64;
    });
}

function doPost(e) {
  var out = { ok: false };
  try {
    var key = PropertiesService.getScriptProperties().getProperty("MAIL_KEY");
    var d = JSON.parse(e.postData.contents);
    if (key && d.key === key && isAllowed(d)) {
      MailApp.sendEmail({
        to: d.to,
        subject: d.subject,
        body: d.text,
        htmlBody: d.html,
        name: SENDER,
        attachments: (d.attachments || []).map(function (f) {
          return Utilities.newBlob(Utilities.base64Decode(f.base64), "application/pdf", f.filename);
        }),
      });
      out.ok = true;
    }
  } catch (err) {
    console.error("send failed: " + err.message);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
