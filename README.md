# WearShop – clothing shop manager

Multi-tenant inventory, billing and reports for clothing shops.

| Part | Tech | Folder |
|---|---|---|
| Backend service | Java 21, Spring Boot 3, MongoDB (GridFS for logo/proof), Redis | `backend/` |
| Frontend service | Angular 19 (served by nginx, proxies `/api` to the backend) | `frontend/` |

## Run with Docker
```
cp .env.example .env      # set JWT_SECRET
docker compose up --build
```
Open http://localhost (or the `WEB_PORT` you set) and click **Register your shop**.

## Run for development
Needs Java 21, Node 20+, MongoDB and Redis running locally.
```
cd backend  && ./mvnw spring-boot:run          # http://localhost:8080  (MONGO_URI, REDIS_HOST, JWT_SECRET env vars)
cd frontend && npm install && npm start        # http://localhost:4200  (proxies /api -> :8080)
```
Note: Maven needs `JAVA_HOME` to point to JDK 21.

## What's inside
* **Shop & users** – shop registration (profile, GST id, logo, business proof stored as bytes in MongoDB via GridFS), owner login, staff accounts.
  Roles: **ADMIN** (everything) and **STAFF** (billing, a personal sales dashboard with only their own bills, inventory view and add-new-item only; no edit/restock/bulk upload, invoice list, shop reports, staff, settings, product delete or invoice cancel). Admins see a per-staff sales breakdown on the dashboard.
* **Inventory** – item type (Pant / Shirt / T-Shirt … editable in settings) and sizes XS–XXL with stock per size, sold counts, stock history.
  Add one by one or **bulk upload** (.xlsx/.csv, template provided, per-row error report, Add or Set mode).
  A size whose stock is at/below the item's threshold shows **red** in the UI (no notifications). Prices are on the item because billing needs them.
* **Billing** – POS screen, per-shop sequential invoice numbers, discount (% or amount), shop tax %, payment mode, PDF invoice with logo.
  Stock is deducted atomically (no overselling under concurrency); cancelling an invoice returns the stock.
* **Dashboard / reports** – Daily, Weekly, Monthly, Yearly and custom date range: sales, items sold, invoices, trend chart, top items, by type/size/payment; stock report (stocked / sold / remaining); Excel export.

## Design notes
* **Tenancy**: every document carries `tenantId`, always taken from the authenticated user (never from request input); all repository/queries filter by it. Cross-tenant access returns 404.
* **Auth**: JWT access token (30 min) + rotating refresh token kept in Redis; logout blacklists the token; role/active flags are re-read from the DB on every request so deactivation is immediate; login lock after 5 failures per email for 15 min.
* **Redis**: refresh tokens, login throttling, token blacklist, cached logo bytes, cached sales reports (cleared when an invoice is created/cancelled). If Redis is slow the caches simply miss; login/refresh do need it.
* Passwords: BCrypt. Uploaded files are validated by content (magic bytes), not by extension.

## Configuration (env vars)
`MONGO_URI`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `JWT_SECRET` (≥32 chars), `JWT_ACCESS_TTL_MINUTES`, `JWT_REFRESH_TTL_DAYS`, `CORS_ORIGINS`.
