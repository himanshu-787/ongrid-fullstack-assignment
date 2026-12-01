# Frontend Implementation

## Summary of Changes
All frontend defects identified in [`CODEBASE_ISSUES.md`](CODEBASE_ISSUES.md) have been resolved in [`frontend/src/App.jsx`](frontend/src/App.jsx) and [`frontend/src/index.css`](frontend/src/index.css) while preserving the existing React + Vite + Recharts dark dashboard design.

### Key Fixes & Improvements
1. **Numeric Page Total (`BUG-04`):** Replaced string concatenation (`0 + e.amount`) with `Number(item.amount) || 0` formatted to 2 decimal places (`formatAmount`), and added the monthly total display alongside it.
2. **Pagination Math & Edge Cases (`BUG-05`, `POT-02`):** Changed `Math.floor(total / perPage)` to `Math.ceil(total / perPage)` so partial final pages are reachable, and automatically step back a page if the last item on `page > 1` is deleted.
3. **Chart Contract Alignment (`BUG-06`, `BUG-07`):**
   - Monthly category bar chart now reads `value` (with safe fallback `row.value ?? row.amt`) matching `<Bar dataKey="value" />`.
   - 6-month trend loader checks `r.ok`, supports `monthly_series` (`{month, total}`) with fallback, and formats tooltip values consistently.
4. **Period Input & Local Date Handling (`BUG-09`, `POT-01`):**
   - Stored `yearInput` and `monthInput` as strings validated against `1900–2100` and `1–12` before querying `/api/reports/monthly`, preventing `month=0` 500 errors when clearing inputs.
   - Defaulted `expense_date` to the user's local calendar date (`getTodayLocalISO()`) instead of UTC `toISOString()`.
5. **Form Validation, Error Handling & Loading States (`CQ-04`):**
   - Added client-side validation for category creation (non-empty trimmed name) and expense creation (category selected, finite positive amount, valid `YYYY-MM-DD` date).
   - Added `try/catch` and `!r.ok` checks across all `fetch` calls with section-specific error states (`catError`, `formError`, `reportError`, `chartError`, `listError`).
   - Added in-flight disabled/loading states (`submittingCat`, `submittingExpense`, `deletingExpenseId`, `deletingCategoryId`, `loadingExpenses`).
   - Exposed category removal buttons (`×`) wired to `DELETE /api/categories/:id`.
6. **Accessibility & Responsive Layout (`CQ-05`, `CQ-06`):**
   - Associated every `<label htmlFor="...">` with its input/select `id`, added `aria-label` to delete buttons, and added visible `:focus-visible` focus rings.
   - Wrapped the expense table in `.table-wrap` (`overflow-x: auto`) and added mobile responsive rules (`@media (max-width: 600px)`).
