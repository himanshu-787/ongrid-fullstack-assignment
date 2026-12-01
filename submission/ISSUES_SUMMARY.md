# Issues Summary — OnGrid Assignment Submission

- **Total Confirmed Issues Found:** **12**
- **Total Confirmed Issues Fixed:** **12**
- **Remaining Confirmed Issues:** **0**

*(In addition to the 12 confirmed bugs below, 4 potential edge cases, 6 code-quality/a11y enhancements, and 3 configuration/security hardenings were also addressed and documented in [`../CODEBASE_ISSUES.md`](../CODEBASE_ISSUES.md).)*

## Confirmed Issues Fixed

| ID | Layer | Summary | Fix |
|---|---|---|---|
| **BUG-01** | Backend | `GET /api/expenses` used `offset = page * per_page`, skipping Page 1 | Changed to `(page - 1) * per_page` + param validation |
| **BUG-02** | Backend | `GET /api/expenses` omitted `is_deleted == 0` in query and `total` count | Filtered `Expense.is_deleted == 0` for both rows and `total` |
| **BUG-03** | DB / Backend | `expense.amount` stored as `VARCHAR(32)` without numeric validation | Migrated to `DECIMAL(12, 2)` / `Numeric(12, 2)` + `Decimal` validation |
| **BUG-04** | Frontend | `pageTotal` concatenated strings (`0 + "12.50"`) | Parsed `Number(item.amount)` and formatted to 2 decimals |
| **BUG-05** | Frontend | `totalPages` used `Math.floor(total / perPage)`, blocking final partial page | Changed to `Math.ceil(total / perPage)` |
| **BUG-06** | Integration | Monthly category chart read `dataKey="value"` while API returned `amt` | Standardized on `value` in API and chart |
| **BUG-07** | Integration | 6-month trend read `monthly_series[].month/total` while API returned `trend_rows[].period/spend` | Standardized on `monthly_series: [{month, total}]` |
| **BUG-08** | Backend / DB | `DELETE /api/categories/<cid>` caused MySQL `IntegrityError` (500) on FK constraint | Return `409` if active expenses exist; purge only soft-deleted child rows |
| **BUG-09** | Backend / Frontend | Clearing Year/Month inputs sent `0`, crashing `date(year, month, 1)` (500) | Validated period bounds in UI and backend (`400` on invalid) |
| **BUG-10** | Backend | `POST /api/expenses` crashed (500) on non-integer `category_id` or bad `expense_date` | Added strict type/format/range validation returning `400` |
| **BUG-11** | Dependencies | Missing `cryptography` in `requirements.txt` broke MySQL 8.0 `caching_sha2_password` auth | Added `cryptography==50.0.2` to `requirements.txt` |
| **BUG-12** | Config | Unescaped `MYSQL_USER`/`MYSQL_PASSWORD` in `SQLALCHEMY_DATABASE_URI` failed on `@` in password | URL-encoded credentials with `urllib.parse.quote_plus` |

## Testing Results
- **Backend (`pytest`):** 7 / 7 tests passed (`backend/tests/test_api.py`).
- **Frontend (`vitest`):** 3 / 3 tests passed (`frontend/src/App.test.jsx`).
- **Production Build (`vite build`):** Succeeded cleanly (`dist/` generated).
- **Live End-to-End Verification (Flask + MySQL 8.0 + Vite):** All user flows verified in browser with zero console errors.
