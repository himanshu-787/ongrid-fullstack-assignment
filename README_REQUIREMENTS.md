# README Requirements Analysis

Source of truth: [`README.md`](README.md) from `raj454raj/ongrid-hiring-assignment` (commit `c36b150`).

## Assignment Overview (Plain-Language Summary)
The assignment is a **Personal Expense Tracker** web application built with a **Flask** REST API (`backend/`), a **MySQL** relational database (`backend/schema.sql`), and a **React + Vite** dashboard (`frontend/`).

The application is intended to allow a user to:
1. Create and view expense categories (e.g., Food, Travel, Utilities).
2. Add expenses with a category, numeric amount, date, and optional description.
3. View a paginated list of active (non-deleted) expenses and soft-delete expenses.
4. View the total amount on the current expense page accurately.
5. View a monthly category-breakdown bar chart for a selected Year and Month.
6. View a 6-month spending trend bar chart.

The existing codebase contains intentional and structural bugs across the frontend, backend, database schema, and API integration. Our job is to set up the environment, diagnose at least 5 real issues (actually finding and verifying all issues present), fix them cleanly, verify end-to-end operation, write tests, and submit the required deliverables.

## Requirements Matrix

| Requirement | Existing Status | Required Action | Priority |
|---|---|---|---|
| Setup backend (`backend/`) with Flask + MySQL and `.env` | Incomplete (`.env` not created; dependencies not installed) | Create venv, install `requirements.txt`, configure `.env`, initialize MySQL schema | High |
| Setup frontend (`frontend/`) with React + Vite | Incomplete (`node_modules/` not installed) | Run `npm install` and verify Vite dev server + `/api` proxy | High |
| Create & list expense categories (`GET/POST /api/categories`) | Working (minor validation/error handling gaps) | Verify endpoint, add trim/length validation, ensure proper UI feedback | Medium |
| Delete category (`DELETE /api/categories/<cid>`) | Broken (`IntegrityError` FK constraint failure when category has expenses) | Fix deletion logic so FK constraints are respected safely without 500 error | High |
| List paginated expenses (`GET /api/expenses`) | Broken (off-by-one `offset = page * per_page`; returns soft-deleted `is_deleted=1` rows; total includes deleted rows) | Fix offset to `(page - 1) * per_page`, filter `is_deleted == 0`, validate pagination params | High |
| Create expense (`POST /api/expenses`) | Broken/Incomplete (stores `amount` as unvalidated string; crashes reports on invalid amount/date) | Store `amount` as numeric `DECIMAL(10, 2)`, validate amount > 0, valid date, valid category | High |
| Soft-delete expense (`DELETE /api/expenses/<eid>`) | Partially Broken (sets `is_deleted=1` in DB, but `GET /api/expenses` still returns deleted items) | Ensure `GET /api/expenses` excludes deleted items and handle already-deleted IDs cleanly | High |
| Page total calculation in UI | Broken (string concatenation `0 + "12.50" = "012.50"`) | Parse/return numeric amounts and sum numerically formatted to 2 decimal places | High |
| Pagination controls (`Prev` / `Next`) in UI | Broken (`Math.floor(total / perPage)` prevents navigating to last partial page) | Use `Math.ceil(total / perPage)` and handle page bounds when deleting last item on a page | High |
| Monthly category breakdown chart (`GET /api/reports/monthly`) | Broken (API returns `amt` field; chart reads `dataKey="value"`; invalid year/month crashes 500) | Align API/UI field names, validate `year`/`month` parameters, aggregate cleanly | High |
| 6-month trend chart (`GET /api/reports/monthly-trend`) | Broken (API returns `trend_rows[].period/spend`; UI reads `monthly_series[].month/total`) | Align API response & frontend mapping so trend chart renders accurately | High |
| End-to-end wiring & error/loading states | Incomplete (missing `!r.ok` checks, missing try/catch, missing form validation) | Add proper API error handling, client validation, loading states, responsive/accessible UI | Medium |
| Find at least 5 issues in the codebase | Pending audit | Document all confirmed issues with root cause, repro, fix, and verification | High |
| Record screen + webcam video & generate `git diff` | Pending implementation | Prepare `submission/VIDEO_SCRIPT.md` and `submission/git-diff.txt` (< 1 MB) | High |
