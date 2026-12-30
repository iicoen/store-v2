# Online Store – Version 2

A full-stack online store built with React, Node.js, Express, and MySQL.

This is the ongoing version. It started as a copy of [version 1](https://github.com/iicoen/store), which was built as a final project and stays unchanged.

- [CHANGELOG.md](CHANGELOG.md): what each update added
- [ROADMAP.md](ROADMAP.md): what is planned next

## Features

- Customer registration and login with bcrypt password hashing and JWT authentication
- Password reset by email
- Product and category browsing
- Shopping cart with add, update, remove, and clear operations
- Checkout flow with payment-details validation
- Invoice persistence, PDF invoice generation, and invoice delivery by email
- Previous invoice history and invoice item details
- One login for everyone. Store managers switch to admin mode from inside the store to manage products, customers, orders, categories, and reports. Admin mode requires a confirmed email and, unless the manager turns it off, an email link on each new browser

Payment is a demo: no charge is made and card details are not stored. Card details are only checked for format, Israeli ID, and expiry. Orders are saved as `Pending`, and the admin can mark them as paid or cancel them. Canceling returns the items to stock. An inactive PayPal starting point for a future version is preserved in `backend/server/payments/paypal.skeleton.js`; it is not imported by the server or checkout route.

## Tech stack

- Frontend: React, React Router, Axios, Material UI
- Backend: Node.js, Express, JWT, bcrypt, Nodemailer, PDFKit
- Database: MySQL

## Project structure

```text
frontend/          React application
backend/server/    Express API
  routes/          API routes, one file per topic
  scripts/         Database update script
database/          Database updates (migrations) and optional demo data
```

## Getting started

### 1. Create the database

Create an empty MySQL database. The tables are created in step 2.

```bash
mysql -u root -p -e "CREATE DATABASE store_v2;"
```

Use a separate database from version 1, so that changes here cannot affect it.

### 2. Configure the backend

Copy `backend/server/.env.example` to `backend/server/process.env` and fill in your local values.

```bash
cd backend/server
npm install
npm run migrate
npm start
```

`npm run migrate` creates the tables, or updates an existing database without deleting its data. Run it again after every `git pull`.

The API runs on `http://localhost:3001` by default.

### 3. Configure the frontend

Copy `frontend/.env.example` to `frontend/.env`.

```bash
cd frontend
npm install
npm start
```

The frontend runs on `http://localhost:3000` by default.

## Stores

Several stores share one site and one database. The store name is the first part of the address:

- Site: `http://localhost:3000/main`
- API: `http://localhost:3001/stores/main/api/products`

`npm run migrate` creates the first store, `main`, and moves existing data into it. Every table has a `store_id` column, and every query must filter by `req.store.store_id`. The foreign keys include `store_id`, so the database rejects links between different stores. Customers have a separate account in each store, and a login to one store is not valid in another.

A manager can close a store under "הגדרות חנות" in the admin area. The API then answers `423` unless the request carries the store's code in the `X-Store-Code` header. Login, password reset and the admin area stay open. The same screen controls the "demo site" line, which also marks invoices as demo documents.

Under "עיצוב החנות" a manager chooses the theme, main colour and logo of the store. Themes are defined in `frontend/src/theme/themes.js` and `frontend/src/css/themes.css`; the server accepts only the names listed in `backend/server/utils/storeDesign.js`. The admin area always uses the `clean` theme.

## Environment variables

Backend (`backend/server/process.env`):

- `DB_HOST`
- `DB_USER`
- `DB_PASSWORD`
- `DB_NAME`
- `DB_PORT` — default 3306. TiDB Cloud uses 4000.
- `DB_SSL` — set to `true` for a cloud database. The connection is encrypted and the server certificate is verified.
- `DB_CONNECTION_LIMIT` — maximum simultaneous database connections (default 10).
- `SECRET_KEY`
- `EMAIL_USER`
- `EMAIL_PASS`
- `MAIL_URL`, `MAIL_KEY` — optional. When both are set, emails go through the Google script in `backend/mail-script` instead of SMTP. Needed on hosts that block SMTP, such as Render's free plan.
- `ADMIN_EMAIL` — email of the main admin, who can manage every store and appoint store managers. Register in the store with this email, log in, and click "מעבר למצב מנהל". The first time, and on every new browser, a confirmation link is sent to this address; open it in that browser. The browser is then trusted for 30 days. This requires working `EMAIL_USER`, `EMAIL_PASS`, and `FRONTEND_URL` values.
- `FRONTEND_URL` — public frontend URL used in password-reset emails.
- `CORS_ORIGIN` — allowed frontend origin, or a comma-separated list of origins.
- `PORT` — backend port. Cloud platforms usually provide this automatically.
- `TRUST_PROXY` — the number of proxies in front of the backend, so login limits count each visitor separately (`3` on Render). Too low groups visitors together; too high lets a visitor fake their address.
- `AUTH_RATE_LIMIT` — failed login, registration, or password-reset requests allowed per address every 15 minutes (default 20).
- `CODE_RATE_LIMIT` — wrong store access codes allowed per address every 15 minutes (default 30).

Frontend (`frontend/.env`):

- `REACT_APP_API_URL`

Never commit real passwords, tokens, or other secrets.

### Auth debug logging

Set `AUTH_DEBUG=true` in `backend/server/process.env` to log safe authentication stages (masked identity/email, lookup row counts, bcrypt match result, and update affected rows). Passwords, full password hashes, and reset tokens are never logged. Set it back to `false` when finished.

Regular users can sign in with either their email address or identity number. Email and identity number are unique per account.

Checkout reads cart items and prices from the database, saves the invoice and items in a transaction, decrements stock, and clears the cart before responding. If invoice PDF/email delivery fails after the order is saved, the response includes `emailSent: false` and a warning code. The Hebrew invoice font (Rubik, SIL Open Font License) is included in `backend/server/assets/fonts/`; set `INVOICE_FONT_PATH` to use a different one.

Optional demo categories and products for the `main` store are in `database/seed.sql`. It contains no customers, users, passwords, or orders and is safe to run more than once.

Password reset links expire after 60 minutes. Requesting a new link invalidates previous reset links for the same email.

## Updating stock from a file

In admin mode, "עדכון מלאי מקובץ" in the product screen accepts `xlsx` and `csv` files, up to 2,000 rows. The file needs a header row with `שם מוצר` (product name) or `מספר מוצר` (product number), and at least one more column: `כמות` (quantity), `מחיר` (price), `קטגוריה` (category), or `כמות מומלצת` (recommended quantity). An empty cell keeps the current value. "הורדת המלאי ל-Excel" creates a file in this format.

The browser reads the file and sends only the rows. The server checks every row, returns a preview, and saves only if the store has not changed since the preview.

## Changing the database

Every change to the tables is a new numbered file in `database/migrations`, for example `007_add_invoice_numbers.sql`. `npm run migrate` runs only the files that have not run yet, in order, and records them in the `schema_migrations` table. Never edit a file that has already run; add a new one.

If a file fails halfway, MySQL keeps the changes made before the error. Back up a database with real data before updating it.

A new, empty TiDB cloud database is built from `database/cloud_schema.sql` instead, because TiDB has no triggers and cannot run file 002. Files after the ones listed at its top run normally, so they must work in both MySQL and TiDB: no triggers, and never add a column and an index on it in the same `ALTER TABLE`.

## Tests

```bash
cd backend/server
npm test
```

The API tests need a separate, empty MySQL database whose name ends with `_test`. The tests create the tables themselves. **They delete all data in that database.** They are skipped unless `TEST_DB_NAME` is set:

```bash
TEST_DB_NAME=store_v2_test npm test                   # macOS / Linux
$env:TEST_DB_NAME="store_v2_test"; npm test           # Windows PowerShell
```

Frontend: `cd frontend && npm test`.

## Deployment notes

`render.yaml` describes a free deployment on Render with a TiDB Cloud database. Secrets are entered in the Render dashboard, never in the file. It is live at https://store-v2-site.onrender.com/main. The free server sleeps after 15 minutes without visitors, so the first request can take about a minute.

Deploy the React frontend and Express backend as separate services, or serve the frontend build from a static host. Provision a MySQL database, set the backend environment variables in the hosting platform, and run `npm run migrate` in `backend/server`. Set `REACT_APP_API_URL` to the public backend URL before building the frontend. The database starts empty unless you optionally run `database/seed.sql`; register the admin user with `ADMIN_EMAIL`, then add categories and products from the admin area.
