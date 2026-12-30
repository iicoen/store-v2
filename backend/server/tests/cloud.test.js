// בדיקות של החלקים שנוספו בשביל הענן, בלי מסד ובלי לשלוח מיילים באמת
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const vm = require("node:vm");
const { sendMail } = require("../utils/mailer");

const KEY = "k".repeat(64);

// מריץ את הסקריפט של Google מול שירותי Google מדומים
function loadMailScript() {
  const sent = [];
  const sandbox = {
    console: { log() {}, error() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => KEY }) },
    MailApp: { sendEmail: (mail) => sent.push(mail) },
    Utilities: {
      base64Decode: (text) => Buffer.from(text, "base64"),
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
    },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ setMimeType: () => text }) },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../mail-script/Code.gs"), "utf8"), sandbox);
  return { sent, post: (contents) => sandbox.doPost({ postData: { contents } }) };
}

test("מייל דרך הסקריפט: מהשרת ועד השליחה, כולל חשבונית", async (t) => {
  const script = loadMailScript();
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => res.end(script.post(body)));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const before = { MAIL_URL: process.env.MAIL_URL, MAIL_KEY: process.env.MAIL_KEY };
  t.after(() => {
    server.close();
    server.closeAllConnections();
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  process.env.MAIL_URL = `http://localhost:${server.address().port}`;
  process.env.MAIL_KEY = KEY;

  const mail = { to: "a@example.com", subject: "חשבונית", html: '<p>שלום &#38; ברכה</p><a href="https://x.test/1">קישור</a>' };
  await sendMail({ ...mail, attachments: [{ filename: "invoice_7.pdf", content: Buffer.from("PDF") }] });
  assert.equal(script.sent[0].to, "a@example.com");
  assert.equal(script.sent[0].htmlBody, mail.html);
  assert.match(script.sent[0].body, /שלום & ברכה/);
  assert.match(script.sent[0].body, /קישור: https:\/\/x\.test\/1/);
  assert.equal(script.sent[0].attachments[0].name, "invoice_7.pdf");
  assert.equal(script.sent[0].attachments[0].bytes.toString(), "PDF");

  // הסקריפט מסרב: מפתח שגוי, כמה נמענים, או קובץ שאינו PDF
  await assert.rejects(sendMail({ ...mail, to: "a@example.com,b@example.com" }), { code: "MAIL_SCRIPT_FAILED" });
  await assert.rejects(sendMail({ ...mail, attachments: [{ filename: "x.exe", content: Buffer.from("x") }] }), { code: "MAIL_SCRIPT_FAILED" });
  process.env.MAIL_KEY = "wrong";
  await assert.rejects(sendMail(mail), { code: "MAIL_SCRIPT_FAILED" });
  assert.equal(script.sent.length, 1);
});

test("החשבונית בשעון ישראל, גם כשהשרת בחו\"ל", (t) => {
  t.after(() => require("../config/database").end());
  process.env.SECRET_KEY ||= "test-secret";
  const { formatInvoiceDate } = require("../routes/checkout");
  assert.equal(formatInvoiceDate(new Date("2026-12-30T22:30:00Z")), "31/12/2026 00:30");
  assert.equal(formatInvoiceDate(new Date("2026-07-01T10:05:00Z")), "01/07/2026 13:05");
});
