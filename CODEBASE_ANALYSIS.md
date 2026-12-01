# Codebase Analysis

## Architecture Overview
The project follows a classic two-tier decoupled architecture:
- **Frontend (`frontend/`)**: Single-page React 18 application bundled by Vite 5. Uses native `fetch` against `/api/*`, proxied in development to `http://127.0.0.1:5001` via `frontend/vite.config.js`. Charts are rendered using `recharts`.
- **Backend (`backend/`)**: Flask 3.0 application using Flask-SQLAlchemy 3.1.1 + PyMySQL 1.1.0 to talk to MySQL 8.0, with Flask-CORS enabled and `python-dotenv` for environment configuration.
- **Database (`backend/schema.sql`)**: MySQL database `expense_tracker` with two tables: `category` and `expense`.

## File-by-File Inventory

### Backend (`backend/`)
1. [`backend/.env.example`](backend/.env.example)
   - Defines `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`.
2. [`backend/config.py`](backend/config.py)
   - Loads `.env` via `load_dotenv()`.
   - Builds `SQLALCHEMY_DATABASE_URI` with `mysql+pymysql://...` from env vars.
   - Note: Password is interpolated directly without URL encoding; `SECRET_KEY` defaults to `"dev"`.
3. [`backend/models.py`](backend/models.py)
   - `Category`: `id` (PK), `name` (String 128, unique, not null), `created_at` (DateTime).
   - `Expense`: `id` (PK), `category_id` (FK -> `category.id`, not null), `amount` (**String(32)**, not null), `description` (String 512), `expense_date` (Date, not null), `is_deleted` (Integer, default 0), `created_at` (DateTime), relationship `category`.
4. [`backend/schema.sql`](backend/schema.sql)
   - DDL creating `expense_tracker` database, `category` table, and `expense` table (`amount VARCHAR(32) NOT NULL`, `is_deleted TINYINT(1) DEFAULT 0`, `FOREIGN KEY (category_id) REFERENCES category(id)`).
5. [`backend/app.py`](backend/app.py)
   - `create_app()` initializes Flask, SQLAlchemy, CORS, runs `db.create_all()`, and registers 8 endpoints:
     - `GET /api/categories` — lists all categories ordered by name.
     - `POST /api/categories` — creates a category (checks empty & duplicate name).
     - `DELETE /api/categories/<int:cid>` — soft-deletes category's expenses then attempts `db.session.delete(c)`.
     - `GET /api/expenses` — paginated list of expenses (`page`, `per_page`).
     - `POST /api/expenses` — creates an expense record.
     - `DELETE /api/expenses/<int:eid>` — soft-deletes an expense (`is_deleted = 1`).
     - `GET /api/reports/monthly` — aggregates active expenses by category for `(year, month)`.
     - `GET /api/reports/monthly-trend` — aggregates active expenses across the trailing 6 months.
   - Module-level `app = create_app()`, runs on `0.0.0.0:5001` with `debug=True`.
6. [`backend/requirements.txt`](backend/requirements.txt)
   - `flask==3.0.0`, `flask-cors==4.0.0`, `flask-sqlalchemy==3.1.1`, `pymysql==1.1.0`, `python-dotenv==1.0.0`.

### Frontend (`frontend/`)
1. [`frontend/package.json`](frontend/package.json) & [`frontend/package-lock.json`](frontend/package-lock.json)
   - React 18.2, ReactDOM 18.2, Recharts 2.10.3, Vite 5.0.10, `@vitejs/plugin-react` 4.2.1.
2. [`frontend/vite.config.js`](frontend/vite.config.js)
   - Dev server on port `5173`, proxies `/api` to `http://127.0.0.1:5001`.
3. [`frontend/index.html`](frontend/index.html) & [`frontend/src/main.jsx`](frontend/src/main.jsx)
   - Standard Vite React root mount with `React.StrictMode`.
4. [`frontend/src/index.css`](frontend/src/index.css)
   - Dark-themed card layout (`#0f1419` background, `#1a1f26` cards, `#1d9bf0` accent, `#f4212e` danger).
5. [`frontend/src/App.jsx`](frontend/src/App.jsx)
   - Single root component managing state for categories, expenses, pagination, monthly category report, 6-month trend report, add-category form, add-expense form, and delete-expense action.

## Data Flow Summary
1. On mount, `App.jsx` fires 4 `GET` requests (`/api/categories`, `/api/expenses`, `/api/reports/monthly`, `/api/reports/monthly-trend`).
2. Creating or deleting an expense refreshes expenses + both report endpoints.
3. Changing `year` or `month` inputs refreshes `/api/reports/monthly`.
4. Changing `page` refreshes `/api/expenses`.
