# Local Setup Guide

## Prerequisites
- **Python:** 3.11+
- **Node.js & npm:** Node 18+ (verified on v26.13.1 / npm 11.20.0)
- **MySQL:** MySQL Server 8.0 (local service `MySQL80` or Docker container)

## 1. Database Setup
Create the database and tables using [`backend/schema.sql`](backend/schema.sql):

```powershell
mysql -u root -p < backend/schema.sql
```

> **Note for MySQL 8.0 (`caching_sha2_password`):** If your MySQL user uses `caching_sha2_password` or `sha256_password`, ensure `cryptography` is installed in the Python environment (covered in `backend/requirements.txt` updates).

## 2. Backend Setup
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` with your local MySQL credentials (never commit `.env` to Git):
```env
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DATABASE=expense_tracker
```

Run the Flask API server (default port `5001`):
```powershell
python app.py
```

## 3. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```

The Vite dev server starts at `http://localhost:5173` and proxies `/api` requests to `http://127.0.0.1:5001`.

## Baseline Verification Findings (Unmodified Code)
Running the unmodified baseline against MySQL 8.0.41 revealed two immediate startup blockers:
1. `RuntimeError: 'cryptography' package is required for sha256_password or caching_sha2_password auth methods` because `cryptography` was missing from `backend/requirements.txt`.
2. `sqlalchemy.exc.OperationalError (2003): Can't connect to MySQL server on '... @127.0.0.1'` because `backend/config.py` interpolated `MYSQL_PASSWORD` into `SQLALCHEMY_DATABASE_URI` without URL-encoding special characters (`@`).
3. `frontend/` production build (`npm run build`) succeeded cleanly at baseline.
