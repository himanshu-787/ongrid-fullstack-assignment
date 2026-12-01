# Implementation Plan

## Objective
Resolve all confirmed bugs and integration mismatches in the OnGrid Personal Expense Tracker assignment, establish a reproducible local MySQL + Flask + React setup, add comprehensive automated tests, and prepare all submission artifacts.

## Phase-by-Phase Execution Plan

1. **Phase 2 — Codebase Audit (`CODEBASE_ISSUES.md`)**
   - Document all confirmed bugs, potential edge-case bugs, code quality/UX improvements, and security/config concerns with exact file paths, line numbers, reproduction steps, and verification methods.

2. **Phase 3 — Environment Setup & Baseline Verification (`SETUP.md`)**
   - Create Python virtual environment in `backend/venv` and install `requirements.txt` (plus check MySQL 8 auth driver compatibility).
   - Install frontend dependencies in `frontend/node_modules`.
   - Create `backend/.env` (excluded from Git) and verify `backend/.env.example`.
   - Initialize MySQL database `expense_tracker` from `backend/schema.sql`.
   - Start backend and frontend on the unmodified baseline and verify/log baseline failures.

3. **Phase 4 — Frontend Implementation (`FRONTEND_IMPLEMENTATION.md`)**
   - Fix `pageTotal` numeric summation and currency formatting.
   - Fix `totalPages` calculation (`Math.ceil`) and handle page bounds on deletion.
   - Fix Monthly Category BarChart `dataKey` / response alignment.
   - Fix 6-Month Trend BarChart response mapping and error handling.
   - Add client-side form validation, loading/submitting states, proper `!r.ok` + `try/catch` error handling, local date default, accessible `<label htmlFor>` bindings, and responsive table overflow/mobile styling.

4. **Phase 5 — Backend & REST API Implementation**
   - Make `create_app(test_config=None)` testable and clean without deprecated SQLAlchemy 1.x `Query.get()` or `datetime.utcnow()`.
   - Fix `GET /api/expenses` pagination (`(page - 1) * per_page`), `is_deleted == 0` filter on both query and total count, and input bounds validation.
   - Fix `POST /api/expenses` validation (positive finite decimal `amount`, valid `expense_date`, integer `category_id`, trimmed `description`, return `category_name`).
   - Fix `DELETE /api/expenses/<eid>` (404 if not found or already deleted).
   - Fix `DELETE /api/categories/<cid>` (safe handling of associated expenses without FK `IntegrityError`).
   - Fix `GET /api/reports/monthly` (validate `year` and `month`, SQL-level aggregation or accurate Decimal summation, align chart payload).
   - Fix `GET /api/reports/monthly-trend` (align payload keys cleanly, accurate Decimal summation).
   - Add `/api/health` endpoint for readiness checks and global JSON error handlers.

5. **Phase 6 — Database Implementation (`DATABASE_IMPLEMENTATION.md`)**
   - Update `backend/schema.sql` and `backend/models.py` so `expense.amount` uses `DECIMAL(12, 2)` / `db.Numeric(12, 2)` instead of `VARCHAR(32)`.
   - Add composite index `idx_expense_deleted_date (is_deleted, expense_date)` and category FK index for efficient monthly and trend reporting queries.
   - Apply safe schema migration on the existing local MySQL `expense_tracker` database and verify CRUD & data integrity.

6. **Phase 7 — End-to-End Integration**
   - Run full stack (MySQL + Flask + Vite React) and verify every user journey (create category, add expense, paginate, view charts, filter by month/year, delete expense, delete category, invalid input handling) with zero console or 500 errors.

7. **Phase 8 — Testing & Debugging (`TESTING_REPORT.md`)**
   - Add backend `pytest` suite (CRUD, pagination, soft-delete, validation, reporting, category deletion).
   - Add frontend component/unit tests (Vitest + React Testing Library) and verify `npm run build`.

8. **Phase 9 & 10 — Code Review, Security & Production Readiness (`FINAL_CODE_REVIEW.md`)**
   - Audit secrets handling, SQLAlchemy URI encoding, CORS/debug configuration, input sanitization, and production build.

9. **Phase 11–15 — GitHub Push, Git Diff, Video Script & Verification**
   - Push phase-wise commits to `himanshu-787/ongrid-fullstack-assignment`.
   - Generate `submission/git-diff.txt` against baseline `c36b150` (< 1 MB), `submission/ISSUES_SUMMARY.md`, and `submission/VIDEO_SCRIPT.md`.
   - Update root `README.md` and run final verification checklist.
