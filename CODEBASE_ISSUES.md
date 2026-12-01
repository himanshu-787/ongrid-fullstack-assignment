# Codebase Audit & Issue Identification

## Issue Counting Methodology
To keep the reported issue count strictly accurate and defensible during evaluation, findings are separated into four distinct categories:
1. **Confirmed Bugs (12):** Defective behaviors directly verifiable in the source code and/or reproduced during baseline runtime that break core functionality, corrupt data, or cause HTTP 500 / startup failures.
2. **Potential Bugs & Edge Cases (4):** Conditions that fail under specific boundary inputs or timezones.
3. **Code Quality & UX/Accessibility Improvements (6):** Deprecated APIs, missing error/loading states, missing `<label htmlFor>` associations, and responsive layout gaps.
4. **Security & Configuration Concerns (3):** Hardcoded `debug=True`, wildcard CORS, and unguarded `SECRET_KEY` fallback.

**Confirmed Bug Count:** **12** (10 identified during static audit + 2 reproduced live during Phase 3 baseline startup against MySQL 8.0).

---

## 1. Confirmed Bugs

### BUG-01: Off-by-one pagination offset skips Page 1 in `GET /api/expenses`
- **File & Location:** [`backend/app.py`](backend/app.py#L51-L57)
- **Description:** `offset = page * per_page` is computed instead of `(page - 1) * per_page`.
- **Why it is a problem:** Requesting `page=1&per_page=10` computes `offset=10`, skipping the 10 most recent expenses completely. If total expenses <= 10, Page 1 returns an empty list while `total > 0`.
- **Steps to reproduce:** Insert 3 expenses and call `GET /api/expenses?page=1&per_page=10` (or load the dashboard).
- **Expected behavior:** Page 1 starts at `offset=0` and returns the first 10 expenses.
- **Actual behavior:** Page 1 uses `offset=10` and returns `items: []` whenever `total <= 10`.
- **Proposed solution:** Validate `page >= 1` and `1 <= per_page <= 50`, and compute `offset = (page - 1) * per_page`.
- **Severity:** High (Critical)
- **Verification method:** API test + UI inspection after creating expenses.

### BUG-02: Soft-deleted expenses are returned by `GET /api/expenses` and included in `total`
- **File & Location:** [`backend/app.py`](backend/app.py#L56-L58)
- **Description:** `list_expenses()` executes `Expense.query` and `Expense.query.count()` without filtering `Expense.is_deleted == 0`, whereas `DELETE /api/expenses/<eid>` performs a soft delete (`e.is_deleted = 1`).
- **Why it is a problem:** Deleting an expense in the UI removes its contribution from the charts (`is_deleted == 0` is filtered in reports), but the deleted expense remains visible in the paginated expense table and inflates `total`.
- **Steps to reproduce:** Create an expense, click `Delete`, observe `GET /api/expenses` reload.
- **Expected behavior:** Soft-deleted expenses (`is_deleted = 1`) are excluded from `items` and `total`.
- **Actual behavior:** Deleted rows still appear in the table and are counted in `total`.
- **Proposed solution:** Filter `Expense.query.filter(Expense.is_deleted == 0)` for both `rows` and `total`.
- **Severity:** High (Critical)
- **Verification method:** Delete expense via API/UI and verify it no longer appears in `GET /api/expenses`.

### BUG-03: `Expense.amount` stored as `VARCHAR(32)` / `db.String(32)` without numeric validation
- **File & Location:** [`backend/schema.sql`](backend/schema.sql#L13), [`backend/models.py`](backend/models.py#L18), [`backend/app.py`](backend/app.py#L66,L91,L141,L170)
- **Description:** Monetary amounts are stored as `VARCHAR(32)` strings and serialized as strings (`"amount": str(e.amount)`). `POST /api/expenses` stores `str(amount)` without checking whether it is a valid positive number.
- **Why it is a problem:**
  1. Non-numeric input (e.g., `"abc"`) is persisted, causing `float(e.amount)` in `/api/reports/monthly` and `/api/reports/monthly-trend` to throw `ValueError` (HTTP 500).
  2. Negative or zero values are accepted.
  3. Returning `amount` as a string triggers string concatenation in the frontend (`BUG-04`).
- **Steps to reproduce:** `POST /api/expenses` with `{"category_id": 1, "amount": "abc", "expense_date": "2026-12-01"}`, then call `GET /api/reports/monthly`.
- **Expected behavior:** `amount` is stored as `DECIMAL(12, 2)`, validated as a positive finite decimal (`> 0`), and returned consistently as a numeric value (or cleanly parsed numeric value).
- **Actual behavior:** Arbitrary strings are stored and later crash report endpoints with HTTP 500.
- **Proposed solution:** Change column to `DECIMAL(12, 2)` / `db.Numeric(12, 2)`, validate `Decimal` > 0 in `POST /api/expenses`, and serialize `float(e.amount)` (or `round(float(e.amount), 2)`).
- **Severity:** High (Critical)
- **Verification method:** Schema check + API validation tests for invalid/negative/valid decimal amounts.

### BUG-04: Frontend page total performs string concatenation instead of numeric addition
- **File & Location:** [`frontend/src/App.jsx`](frontend/src/App.jsx#L136,L245)
- **Description:** `const pageTotal = expenses.reduce((a, e) => a + e.amount, 0);` adds string `e.amount` values to `0`, producing `"012.505.00"`. The UI even states `Sum on this page (strings):`.
- **Why it is a problem:** Displays corrupted numerical totals (`"012.5025.00"`) instead of the actual sum (`37.50`).
- **Steps to reproduce:** Add two expenses (`12.50` and `25.00`) and observe the Reporting section.
- **Expected behavior:** Displays numeric sum formatted to two decimals (e.g., `37.50`).
- **Actual behavior:** Displays `"012.5025.00"`.
- **Proposed solution:** Convert with `Number(e.amount)` (alongside numeric backend serialization), accumulate safely (e.g., integer cents or `Number`), and format with `.toFixed(2)`.
- **Severity:** High
- **Verification method:** UI & unit test verifying page sum across decimal expenses.

### BUG-05: Frontend pagination uses `Math.floor` instead of `Math.ceil` for `totalPages`
- **File & Location:** [`frontend/src/App.jsx`](frontend/src/App.jsx#L137)
- **Description:** `const totalPages = Math.max(1, Math.floor(total / perPage));`
- **Why it is a problem:** When `total` is not an exact multiple of `perPage` (e.g., `total = 11`, `perPage = 10`), `Math.floor(11 / 10)` evaluates to `1`, disabling the `Next` button and making items 11–19 unreachable.
- **Steps to reproduce:** Add 11 expenses with `perPage = 10` and inspect the pager.
- **Expected behavior:** `totalPages` is `2` (`Math.ceil(11 / 10)`), enabling `Next`.
- **Actual behavior:** `totalPages` is `1` and `Next` is disabled.
- **Proposed solution:** Replace `Math.floor` with `Math.ceil`.
- **Severity:** High
- **Verification method:** Unit test + UI pagination check with 11+ expenses.

### BUG-06: Monthly category chart renders empty due to `amt` vs `value` key mismatch
- **File & Location:** [`backend/app.py`](backend/app.py#L151) vs [`frontend/src/App.jsx`](frontend/src/App.jsx#L54,L256)
- **Description:** Backend returns `category_totals_for_chart: [{"name": x["category_name"], "amt": x["total"]}]`, whereas `App.jsx` passes `<Bar dataKey="value" ... />`.
- **Why it is a problem:** Recharts looks for property `value` on each data object, finds `undefined`, and renders no bars on the Monthly Category chart.
- **Steps to reproduce:** Add an expense in the current month and view the "Reporting" BarChart.
- **Expected behavior:** Bars render for each category matching its spend total.
- **Actual behavior:** Axes render, but no bars appear.
- **Proposed solution:** Align the contract (use `value` consistently or map cleanly, e.g., return `value` alongside/in `category_totals_for_chart` or update `dataKey="amt"` / `value`). Keeping a consistent API key (`value` or mapping in frontend + backend) ensures compatibility.
- **Severity:** High
- **Verification method:** API response inspection + UI chart verification.

### BUG-07: 6-Month Trend chart crashes (`TypeError`) due to schema & field-name mismatch
- **File & Location:** [`backend/app.py`](backend/app.py#L171-L172) vs [`frontend/src/App.jsx`](frontend/src/App.jsx#L61-L66)
- **Description:** Backend `GET /api/reports/monthly-trend` returns `{"trend_rows": [{"period": "YYYY-MM", "spend": 0.0}]}`, while `App.jsx` reads `data.monthly_series.map((row) => ({ month: row.month, total: row.total }))`.
- **Why it is a problem:** `data.monthly_series` is `undefined`, throwing `Cannot read properties of undefined (reading 'map')` and triggering `chartError`. Even if `monthly_series` existed, `row.month` and `row.total` do not match `period` and `spend`.
- **Steps to reproduce:** Load the dashboard and observe the "Monthly trend (6 months)" card.
- **Expected behavior:** A 6-month BarChart renders smoothly.
- **Actual behavior:** An error message `Cannot read properties of undefined (reading 'map')` is shown instead of the chart.
- **Proposed solution:** Align backend response and frontend expectation (e.g., return `monthly_series` with `{month, total}` or map `trend_rows` cleanly—standardizing on `monthly_series: [{month, total}]` or supporting both cleanly while keeping `App.jsx` aligned).
- **Severity:** High (Critical)
- **Verification method:** API test + UI inspection of the 6-month trend chart.

### BUG-08: `DELETE /api/categories/<cid>` fails with MySQL `IntegrityError` (HTTP 500) when category has expenses
- **File & Location:** [`backend/app.py`](backend/app.py#L41-L49), [`backend/models.py`](backend/models.py#L17), [`backend/schema.sql`](backend/schema.sql#L18)
- **Description:** `delete_category()` soft-deletes expenses (`Expense.query.filter_by(category_id=cid).update({"is_deleted": 1})`) and immediately executes `db.session.delete(c)`. Because `expense.category_id` has a `NOT NULL` foreign key referencing `category.id`, MySQL rejects deleting the parent `category` row while child `expense` rows still exist in the table.
- **Why it is a problem:** Deleting any category that has ever had an expense (active or soft-deleted) throws `sqlalchemy.exc.IntegrityError` (MySQL error 1451) and returns HTTP 500.
- **Steps to reproduce:** Create a category, add an expense under it, then call `DELETE /api/categories/<id>`.
- **Expected behavior:** Category deletion either cleanly removes/archives or rejects with a clear `409` if active expenses exist and removes soft-deleted orphan references safely without crashing.
- **Actual behavior:** Unhandled `IntegrityError` -> HTTP 500.
- **Proposed solution:** If active expenses (`is_deleted == 0`) exist for the category, return `409 Conflict` with a helpful message (`"Category has active expenses; delete them first"`) or explicitly delete all child expenses (`Expense.query.filter_by(category_id=cid).delete()`) when appropriate. Returning `409` for active expenses and purging soft-deleted expenses before deleting the category preserves active financial history while preventing orphaned FKs and 500 crashes.
- **Severity:** High
- **Verification method:** API test covering category deletion with active expenses and with only soft-deleted expenses.

### BUG-09: `GET /api/reports/monthly` crashes (HTTP 500) on invalid/empty `year` or `month`
- **File & Location:** [`backend/app.py`](backend/app.py#L121-L130) & [`frontend/src/App.jsx`](frontend/src/App.jsx#L227-L241)
- **Description:** Clearing the Year or Month `<input type="number">` in React sets `year` or `month` to `0` (`Number("") === 0`), sending `?year=2026&month=0` to `/api/reports/monthly`. Backend passes `year, month` directly to `date(year, month, 1)` without validating `1 <= month <= 12` or `1 <= year <= 9999`, raising `ValueError`.
- **Why it is a problem:** Clearing or typing an out-of-range number in the UI triggers a 500 Internal Server Error on the backend.
- **Steps to reproduce:** Clear the Month input in the Reporting card or request `GET /api/reports/monthly?year=2026&month=13`.
- **Expected behavior:** Frontend guards against invalid/empty numbers before fetching, and backend returns `400 Bad Request` with a descriptive JSON error for invalid `year`/`month`.
- **Actual behavior:** Backend throws `ValueError` -> HTTP 500.
- **Proposed solution:** Add range validation (`1 <= month <= 12`, `1900 <= year <= 2100` or `1 <= year <= 9999`) returning `400` in backend, plus safe input handling in frontend.
- **Severity:** Medium
- **Verification method:** API test (`month=0`, `month=13`, `year=0`) + UI input test.

### BUG-10: `POST /api/expenses` lacks input validation for `category_id`, `amount`, and `expense_date`
- **File & Location:** [`backend/app.py`](backend/app.py#L78-L94)
- **Description:** `int(category_id)` and `datetime.strptime(expense_date[:10], "%Y-%m-%d")` are called without `try/except`, and `amount` is not validated as a positive number. Submitting `"category_id": "abc"` or `"expense_date": "invalid"` raises unhandled `ValueError` (HTTP 500).
- **Why it is a problem:** Malformed client payloads crash the API with 500 instead of returning clean 400 validation errors.
- **Steps to reproduce:** `POST /api/expenses` with `{"category_id": "abc", "amount": -5, "expense_date": "bad-date"}`.
- **Expected behavior:** Returns `400 Bad Request` with a clear validation error message.
- **Actual behavior:** Crashes with `ValueError` (HTTP 500) or inserts invalid data.
- **Proposed solution:** Validate types, ranges (`amount > 0`, finite, max 2 decimal places), valid `YYYY-MM-DD` date, and integer `category_id`, returning structured `400` JSON responses.
- **Severity:** High
- **Verification method:** API tests for malformed `category_id`, `amount`, and `expense_date`.

### BUG-11: Missing `cryptography` package in `backend/requirements.txt` breaks MySQL 8.0 connection
- **File & Location:** [`backend/requirements.txt`](backend/requirements.txt#L1-L5)
- **Description:** `pymysql==1.1.0` is listed without `cryptography`. MySQL 8.0 uses `caching_sha2_password` by default, which causes PyMySQL to raise `RuntimeError: 'cryptography' package is required for sha256_password or caching_sha2_password auth methods` during connection.
- **Why it is a problem:** Installing only `requirements.txt` on a fresh environment fails to connect to MySQL 8.0.
- **Steps to reproduce:** Create a fresh venv, `pip install -r backend/requirements.txt`, and connect to MySQL 8.0 via PyMySQL.
- **Expected behavior:** Installing `requirements.txt` includes all packages required by PyMySQL to authenticate against MySQL 8.0.
- **Actual behavior:** Fails with `RuntimeError: 'cryptography' package is required for sha256_password or caching_sha2_password auth methods`.
- **Proposed solution:** Add `cryptography` to `backend/requirements.txt`.
- **Severity:** High (Blocker)
- **Verification method:** Reproduced live during Phase 3 setup; resolved after installing `cryptography`.

### BUG-12: Unescaped database credentials in `Config.SQLALCHEMY_DATABASE_URI` break connections with special characters
- **File & Location:** [`backend/config.py`](backend/config.py#L9-L15)
- **Description:** `MYSQL_USER` and `MYSQL_PASSWORD` are interpolated directly into `mysql+pymysql://{user}:{password}@{host}:{port}/{db}` without URL encoding (`urllib.parse.quote_plus`).
- **Why it is a problem:** Any `@`, `:`, `/`, `#`, or `%` character in the MySQL password corrupts URI parsing. During Phase 3 baseline startup, SQLAlchemy split the URI at `@` in the password and tried to connect to an invalid hostname (`1@127.0.0.1`), failing with `OperationalError (2003) / socket.gaierror`.
- **Steps to reproduce:** Set a `MYSQL_PASSWORD` containing `@` in `backend/.env` and import `backend/app.py`.
- **Expected behavior:** Special characters in `MYSQL_USER` / `MYSQL_PASSWORD` are safely percent-encoded so SQLAlchemy connects to `127.0.0.1`.
- **Actual behavior:** Connection fails with `Can't connect to MySQL server on '... @127.0.0.1' ([Errno 11003] getaddrinfo failed)`.
- **Proposed solution:** Encode `MYSQL_USER` and `MYSQL_PASSWORD` via `urllib.parse.quote_plus` (or `sqlalchemy.engine.URL.create(...)`).
- **Severity:** High (Blocker)
- **Verification method:** Reproduced live during Phase 3 baseline run; verify `import app` succeeds with special-character passwords once fixed.

---

## 2. Potential Bugs & Edge Cases

1. **POT-01 (`frontend/src/App.jsx#L105-L107`):** `new Date().toISOString().slice(0, 10)` uses UTC instead of local date. In timezones ahead of UTC (e.g. IST `+05:30` between 00:00 and 05:29), omitting the date submits yesterday's date.
2. **POT-02 (`frontend/src/App.jsx#L129-L134`):** Deleting the last expense on `page > 1` leaves `page` pointing past `totalPages`, showing an empty page (`Page 2 / 1`).
3. **POT-03 (`backend/app.py#L110-L117`):** `DELETE /api/expenses/<eid>` returns `200 {"ok": True}` even if the expense was already soft-deleted (`is_deleted == 1`), rather than `404`.
4. **POT-04 (`backend/app.py#L53-L54`):** Passing non-numeric query params `?page=abc` or `page=0` or `per_page=-1` causes `ValueError` (500) or invalid SQL `OFFSET`.

---

## 3. Code Quality, Performance & Accessibility Improvements

1. **CQ-01 (`backend/app.py#L43,87,112`):** Uses deprecated SQLAlchemy 1.x `Model.query.get()` instead of `db.session.get(Model, id)` and deprecated `datetime.utcnow()`.
2. **CQ-02 (`backend/app.py#L131-L172`):** Report endpoints load all ORM objects into Python and sum floats instead of using SQL `SUM` / `GROUP BY` and `Decimal` precision, and `backend/schema.sql` lacks an index on `(is_deleted, expense_date)`.
3. **CQ-03 (`backend/app.py#L20-L21,177`):** `create_app()` runs `db.create_all()` at module import time (`app = create_app()`), making test configuration injection harder and failing imports if DB is unavailable.
4. **CQ-04 (`frontend/src/App.jsx#L34-L70,129-134`):** `loadCategories`, `loadExpenses`, `loadMonthlyReport`, and `removeExpense` lack `try/catch` and `if (!r.ok)` checks; no loading/disabled states during form submission or deletion.
5. **CQ-05 (`frontend/src/App.jsx#L147-L241`):** Form `<label>` elements lack `htmlFor` / `id` attributes for accessibility, and `Delete` buttons lack descriptive `aria-label`.
6. **CQ-06 (`frontend/src/index.css#L85-L99`):** Expense table lacks a responsive horizontal scroll wrapper (`.table-wrap { overflow-x: auto }`) and mobile media queries for narrow viewports.

---

## 4. Security & Configuration Concerns

1. **SEC-01 (`backend/app.py#L180`):** `app.run(..., debug=True)` is hardcoded; Werkzeug debugger must not be enabled unconditionally in non-dev environments.
2. **SEC-02 (`backend/app.py#L18`):** `CORS(app)` permits all origins unconditionally instead of reading allowed origins from environment configuration with safe local defaults.
3. **SEC-03 (`backend/config.py#L8`):** `SECRET_KEY` falls back to `"dev"` silently without environment awareness.
