# Video Submission Script (5–8 Minutes)

> **Recording Tip:** Keep your webcam turned on (Loom / OBS / screen + camera) and have the following ready in tabs/windows before hitting Record:
> 1. VS Code / editor showing `CODEBASE_ISSUES.md`, `backend/app.py`, `backend/config.py`, `backend/models.py`, and `frontend/src/App.jsx`
> 2. Terminal ready to run `pytest` and `npm test`
> 3. Live running dashboard at `http://localhost:5173/` (with both Flask and Vite servers running)
> 4. GitHub repository open at `https://github.com/himanshu-787/ongrid-fullstack-assignment`

---

## 1. Introduction (0:00 – 0:30)
"Hi, I'm Himanshu, and this is my walkthrough of the OnGrid Full Stack Developer Intern assignment — the Personal Expense Tracker built with Flask, MySQL, and React with Vite and Recharts. In this video, I'll walk through how I set up the project, the 12 confirmed bugs I discovered across the stack, how I fixed and tested each one, and a live end-to-end demo connected to MySQL 8.0."

## 2. Assignment Overview & Architecture (0:30 – 1:15)
"Let's look at the project structure first. The repository has a decoupled two-tier architecture:
- `frontend/`: A React 18 + Vite application that renders category management, an expense entry form, a paginated expenses table, and two Recharts bar charts, proxying `/api` requests to port `5001`.
- `backend/`: A Flask 3.0 REST API using Flask-SQLAlchemy and PyMySQL connected to a local MySQL 8.0 database (`expense_tracker`).
- `backend/schema.sql`: Defines the `category` and `expense` tables."

## 3. How I Diagnosed & Audited the Codebase (1:15 – 3:30)
"Instead of jumping straight into edits, I started by setting up the environment and tracing the code line by line from database to UI. Here are the **12 confirmed bugs** I found and reproduced:

1. **Setup & Database Connection Blockers (BUG-11 & BUG-12):**
   - When first connecting to MySQL 8.0, PyMySQL threw a `RuntimeError` because `cryptography` was missing from `backend/requirements.txt` for `caching_sha2_password` authentication.
   - Next, `backend/config.py` interpolated `MYSQL_PASSWORD` directly into `SQLALCHEMY_DATABASE_URI` without URL encoding, so a password containing `@` broke SQLAlchemy's host parser. Fixing this with `urllib.parse.quote_plus` got the backend connected cleanly.

2. **Database Schema & Amount Handling (BUG-03 & BUG-04):**
   - In `schema.sql` and `models.py`, `expense.amount` was stored as `VARCHAR(32)` instead of `DECIMAL(12, 2)`, and `POST /api/expenses` accepted arbitrary strings without validation.
   - That caused two bugs: invalid strings would crash report endpoints with HTTP 500 `float()` errors, and in `App.jsx`, `expenses.reduce((a, e) => a + e.amount, 0)` performed JavaScript string concatenation instead of numeric addition.

3. **Pagination & Soft-Delete Bugs (BUG-01, BUG-02, BUG-05):**
   - `GET /api/expenses` computed `offset = page * per_page` instead of `(page - 1) * per_page`, completely skipping Page 1.
   - It also omitted `Expense.is_deleted == 0` in both the query and `total` count, so deleted expenses still appeared in the table even after soft-deletion.
   - On the frontend, `totalPages` used `Math.floor(total / perPage)` instead of `Math.ceil`, disabling the Next button on partial final pages.

4. **Reporting Chart Mismatches & Validation (BUG-06, BUG-07, BUG-08, BUG-09, BUG-10):**
   - In `GET /api/reports/monthly`, the backend returned key `amt`, whereas Recharts `<Bar dataKey="value" />` expected `value` — leaving the category chart blank.
   - In `GET /api/reports/monthly-trend`, the backend returned `trend_rows` with `period` and `spend`, while `App.jsx` read `data.monthly_series` with `month` and `total`, throwing a `TypeError` immediately.
   - Clearing the Year or Month input sent `0`, crashing `date(year, month, 1)` with a 500 `ValueError`.
   - `POST /api/expenses` lacked integer, positive-decimal, and calendar-date validation.
   - Finally, `DELETE /api/categories/<cid>` soft-deleted expenses and then tried to `DELETE` the parent category row, causing a MySQL `IntegrityError` (HTTP 500) due to the `NOT NULL` foreign key."

## 4. Key Fixes & Live Demo (3:30 – 5:30)
*(Switch to the live browser at `http://localhost:5173/`)*
"Let's see the fixed application running end-to-end against MySQL 8.0:
- Here I can add categories like **Food** and **Travel**, and you can see they appear as pills and populate the expense dropdown.
- If I try submitting an invalid or empty expense, client-side validation catches it cleanly before even hitting the server, and the backend also enforces strict `400` validation.
- Now let's add a few expenses — say `12.50` for Food and `25.00` for Travel — using today's prefilled local date.
- Immediately, the paginated table shows Page 1 items, **Sum on this page** displays `37.50` numerically instead of string concatenation, **Monthly total** matches `37.50`, and both the **Reporting** category bar chart and the **6-month trend** chart render accurately.
- If I delete an expense, it is soft-deleted (`is_deleted = 1`), immediately disappears from the table and `total`, and updates both charts.
- If I try deleting a category that still has active expenses, the backend safely returns `409 Conflict` with a clear message instead of crashing with a foreign-key 500 error.
- Reloading the page confirms everything persists cleanly in MySQL."

## 5. Testing, Code Quality & GitHub Workflow (5:30 – 6:45)
*(Switch to terminal and GitHub)*
"To prevent regressions, I wrote automated tests on both sides:
- Running `pytest -v` in `backend/` runs 7 tests covering health checks, URI credential encoding, category deletion FK protection, input validation, pagination, soft-delete filtering, and Decimal report precision — all 7 pass.
- Running `npm test` in `frontend/` runs 3 Vitest + React Testing Library tests covering numeric totals, `Math.ceil` pagination, validation, and add/delete flows — all 3 pass, and `npm run build` produces a clean production bundle.
- On GitHub (`himanshu-787/ongrid-fullstack-assignment`), I preserved the original baseline commit `c36b150` and made clean phase-wise commits for documentation, frontend, backend, database, tests, and code review, with `.env` excluded via `.gitignore`."

## 6. Conclusion (6:45 – 7:15)
"To wrap up, all 12 confirmed issues are documented in `CODEBASE_ISSUES.md` and `submission/ISSUES_SUMMARY.md`, verified end-to-end against MySQL 8.0, and the complete diff from the original assignment commit is saved in `submission/git-diff.txt`. Thank you for reviewing my submission!"
