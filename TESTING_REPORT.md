# Testing Report

## Test Suites Executed

### 1. Backend API & Integration Tests (`pytest`)
- **Command:** `.\venv\Scripts\pytest -v` (inside `backend/`)
- **Test File:** [`backend/tests/test_api.py`](backend/tests/test_api.py)
- **Result:** **7 passed, 0 failed** (0.72s)
- **Coverage Summary:**
  - `test_health_endpoint` — verifies `/api/health` returns `200 {"status": "ok"}`.
  - `test_mysql_uri_escapes_special_characters` — verifies `@`, `:`, `/`, `#`, `%` in credentials are percent-encoded (`BUG-12`).
  - `test_categories_crud_and_validation` — verifies whitespace trimming, empty rejection (`400`), and case-insensitive duplicate rejection (`409`).
  - `test_delete_category_protects_active_and_cleans_soft_deleted` — verifies `409` when active expenses exist and successful deletion without FK `IntegrityError` when only soft-deleted expenses exist (`BUG-08`).
  - `test_expense_validation_rejects_malformed_inputs` — verifies `400` on invalid `category_id`, non-numeric/negative/zero/>2-decimal `amount`, and invalid calendar dates (`BUG-03`, `BUG-10`).
  - `test_expenses_pagination_and_soft_delete_filtering` — verifies `page=1` offset `0`, soft-delete exclusion from `items` and `total`, `404` on repeat deletion, and `400` on invalid `page` (`BUG-01`, `BUG-02`, `POT-03`, `POT-04`).
  - `test_monthly_and_trend_reports` — verifies Decimal precision (`0.10 + 0.20 = 0.30`), exclusion of soft-deleted rows, `value` chart key, `monthly_series` structure, and `400` on out-of-range `year`/`month` (`BUG-06`, `BUG-07`, `BUG-09`).

### 2. Frontend Component & Interaction Tests (`vitest` + `@testing-library/react`)
- **Command:** `npm test` (inside `frontend/`)
- **Test File:** [`frontend/src/App.test.jsx`](frontend/src/App.test.jsx)
- **Result:** **3 passed, 0 failed** (2.63s total; 763ms test runtime)
- **Coverage Summary:**
  - Numeric `Sum on this page` (`37.50`) and `Monthly total` (`37.50`), plus `Math.ceil(11 / 10) = 2` pagination (`BUG-04`, `BUG-05`).
  - Client-side expense form validation and invalid period input handling (`BUG-09`).
  - End-to-end mocked add-expense (`POST`) and delete-expense (`DELETE`) UI flows.

### 3. Production Build Verification
- **Command:** `npm run build` (inside `frontend/`)
- **Result:** **Succeeded** (`vite build` transformed 829 modules into `dist/` in 2.60s).

### 4. End-to-End Live Browser Verification (Flask + MySQL 8.0 + Vite)
- **Target:** `http://127.0.0.1:5173/` proxying `/api` to `http://127.0.0.1:5001/` backed by `MySQL80` (`expense_tracker`).
- **Verified Journeys:**
  - Zero browser console errors or uncaught page errors.
  - Added categories (`Food`, `Travel`), validated inline error on empty expense submission, added 3 expenses (`12.50`, `25.00`, `10.25`), confirmed `47.75` totals and visible bars on both Recharts charts.
  - Deleted `10.25` expense, confirmed immediate table update (`total 2`) and `37.50` totals.
  - Confirmed `409` protection message when attempting to delete `Food` while active expenses exist.
  - Reloaded page and verified full MySQL persistence and responsive layout at both `459x790` mobile and `1280x900` desktop viewports.

## Remaining Limitations / Notes
- `vitest` logs a benign Recharts `ResponsiveContainer` width/height=0 warning under JSDOM (since JSDOM has no CSS layout engine); live browser verification confirmed charts render at full `870x280` (desktop) and `370x280` (mobile).
- Frontend tests mock `fetch`; real HTTP + MySQL behavior is covered by the live browser verification and backend test suite.
