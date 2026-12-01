# Personal Expense Tracker — OnGrid Full Stack Developer Intern Assignment

Full-stack **Personal Expense Tracker** built with **Flask** (REST API), **MySQL 8.0** (SQLAlchemy + PyMySQL), and **React + Vite + Recharts**.

> **Repository:** https://github.com/himanshu-787/ongrid-fullstack-assignment  
> **Upstream Assignment Baseline:** https://github.com/raj454raj/ongrid-hiring-assignment (`c36b150`)

---

## Original Assignment Guidelines

1. Find **at least 5 issues** in the code base (Frontend and/or Backend).
2. Record a video sharing your screen and turning on your video to explain how you went about solving the assignment.
3. Submit via the assignment Google Form.
4. Reference dashboard target: Google Drive screenshot linked in the original assignment README.

---

## Features & Bugs Resolved
- **Categories Management:** Create, list, and safely delete categories (blocks deletion with `409 Conflict` if active expenses exist; purges only soft-deleted child records cleanly instead of throwing a MySQL foreign-key `IntegrityError`).
- **Expense Tracking & Soft Delete:** Create expenses with positive `DECIMAL(12, 2)` amounts and `YYYY-MM-DD` dates; list active (`is_deleted = 0`) expenses with accurate pagination (`(page - 1) * per_page` and `Math.ceil(total / perPage)`).
- **Accurate Totals:** Fixed string concatenation (`0 + "12.50"`) to compute true numeric sums formatted to 2 decimal places (`Sum on this page` and `Monthly total`).
- **Monthly & 6-Month Trend Analytics:** Fixed API/Recharts payload mismatches (`value` key for category totals and `monthly_series` `{month, total}` for the 6-month trend) and added period bounds validation (`year` 1900–2100, `month` 1–12).
- **MySQL 8.0 Connection & Security Hardening:** Added `cryptography` for `caching_sha2_password` auth, URL-encoded DB credentials (`quote_plus`) for special characters like `@`, added composite database indexes, configurable CORS/debug settings, accessible `<label htmlFor>` bindings, and responsive table/mobile layout.

See [`CODEBASE_ISSUES.md`](CODEBASE_ISSUES.md) and [`submission/ISSUES_SUMMARY.md`](submission/ISSUES_SUMMARY.md) for all **12 confirmed bugs** found and fixed.

---

## Technology Stack
- **Frontend:** React 18, Vite 5, Recharts 2.10, CSS, Vitest + React Testing Library
- **Backend:** Python 3.11, Flask 3.0, Flask-CORS 4.0, Flask-SQLAlchemy 3.1, PyMySQL 1.1, cryptography, python-dotenv, pytest
- **Database:** MySQL 8.0

## Architecture
- `frontend/` — Vite React SPA (`http://localhost:5173`), proxying `/api/*` to `http://127.0.0.1:5001`.
- `backend/` — Flask application factory (`create_app`), SQLAlchemy models (`Category`, `Expense`), and REST API endpoints.
- `backend/schema.sql` — MySQL DDL for `expense_tracker` (`category` and `expense` tables with indexes and foreign key constraint).

---

## Prerequisites
- Python 3.11+
- Node.js 18+ and npm
- MySQL Server 8.0+

## Installation & Environment Setup

### 1. Database Setup
```powershell
mysql -u root -p < backend/schema.sql
```

### 2. Backend Setup
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```
Update `backend/.env` with your MySQL credentials (`MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`). Never commit `.env`.

### 3. Frontend Setup
```powershell
cd frontend
npm install
```

---

## Running Instructions

Start the backend API (`http://127.0.0.1:5001`):
```powershell
cd backend
.\venv\Scripts\python app.py
```

Start the frontend dev server (`http://localhost:5173`):
```powershell
cd frontend
npm run dev
```

---

## Testing & Build Instructions

### Backend Tests (`pytest`)
```powershell
cd backend
.\venv\Scripts\pip install -r requirements-dev.txt
.\venv\Scripts\pytest -v
```

### Frontend Tests (`vitest`) & Production Build
```powershell
cd frontend
npm test
npm run build
```

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Service status and available API endpoints |
| `GET` | `/api/health` | Health & DB readiness check (`SELECT 1`) |
| `GET` | `/api/categories` | List all categories ordered by name |
| `POST` | `/api/categories` | Create category (`{ "name": "Food" }`) |
| `DELETE` | `/api/categories/<id>` | Delete category (409 if active expenses exist) |
| `GET` | `/api/expenses?page=1&per_page=10` | Paginated list of active expenses (`is_deleted = 0`) |
| `POST` | `/api/expenses` | Create expense (`category_id`, `amount`, `expense_date`, `description`) |
| `DELETE` | `/api/expenses/<id>` | Soft-delete expense (`is_deleted = 1`) |
| `GET` | `/api/reports/monthly?year=2026&month=12` | Monthly category totals & chart series |
| `GET` | `/api/reports/monthly-trend` | Trailing 6-month spending series (`monthly_series`) |

---

## Project & Submission Documentation
- [`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md) — Phase-by-phase progress tracker
- [`README_REQUIREMENTS.md`](README_REQUIREMENTS.md) — Requirements traceability matrix
- [`CODEBASE_ANALYSIS.md`](CODEBASE_ANALYSIS.md) — Architecture & file inventory
- [`CODEBASE_ISSUES.md`](CODEBASE_ISSUES.md) — Detailed audit of all 12 confirmed bugs + edge cases
- [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) — Execution roadmap
- [`SETUP.md`](SETUP.md) — Environment setup & baseline verification notes
- [`FRONTEND_IMPLEMENTATION.md`](FRONTEND_IMPLEMENTATION.md) — Frontend changes summary
- [`DATABASE_IMPLEMENTATION.md`](DATABASE_IMPLEMENTATION.md) — Schema & indexing changes
- [`TESTING_REPORT.md`](TESTING_REPORT.md) — Automated & end-to-end test results
- [`FINAL_CODE_REVIEW.md`](FINAL_CODE_REVIEW.md) — Security, quality & readiness audit
- [`submission/ISSUES_SUMMARY.md`](submission/ISSUES_SUMMARY.md) — Concise issues & testing summary
- [`submission/VIDEO_SCRIPT.md`](submission/VIDEO_SCRIPT.md) — 5–8 minute demo video script
- [`submission/git-diff.txt`](submission/git-diff.txt) — Diff from baseline commit `c36b150`
