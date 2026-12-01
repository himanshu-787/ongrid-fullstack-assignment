import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

const API = "/api";

function getTodayLocalISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatAmount(val) {
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function App() {
  const today = new Date();
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [page, setPage] = useState(1);
  const [perPage] = useState(10);
  const [total, setTotal] = useState(0);
  const [monthlyByCat, setMonthlyByCat] = useState([]);
  const [monthlyTotal, setMonthlyTotal] = useState(0);
  const [trendData, setTrendData] = useState([]);

  const [yearInput, setYearInput] = useState(String(today.getFullYear()));
  const [monthInput, setMonthInput] = useState(String(today.getMonth() + 1));

  const [form, setForm] = useState({
    category_id: "",
    amount: "",
    description: "",
    expense_date: getTodayLocalISO(),
  });
  const [catName, setCatName] = useState("");

  const [catError, setCatError] = useState("");
  const [formError, setFormError] = useState("");
  const [reportError, setReportError] = useState("");
  const [chartError, setChartError] = useState("");
  const [listError, setListError] = useState("");

  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [submittingCat, setSubmittingCat] = useState(false);
  const [submittingExpense, setSubmittingExpense] = useState(false);
  const [deletingExpenseId, setDeletingExpenseId] = useState(null);
  const [deletingCategoryId, setDeletingCategoryId] = useState(null);

  const parsedYear = Number(yearInput);
  const parsedMonth = Number(monthInput);
  const isPeriodValid =
    Number.isInteger(parsedYear) &&
    parsedYear >= 1900 &&
    parsedYear <= 2100 &&
    Number.isInteger(parsedMonth) &&
    parsedMonth >= 1 &&
    parsedMonth <= 12;

  const loadCategories = useCallback(async () => {
    try {
      const r = await fetch(`${API}/categories`);
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        throw new Error((data && data.error) || "Failed to load categories");
      }
      setCategories(Array.isArray(data) ? data : []);
    } catch (e) {
      setCatError(String(e.message || e));
    }
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoadingExpenses(true);
    setListError("");
    try {
      const r = await fetch(
        `${API}/expenses?page=${page}&per_page=${perPage}`
      );
      const data = await r.json().catch(() => null);
      if (!r.ok || !data) {
        throw new Error((data && data.error) || "Failed to load expenses");
      }
      setExpenses(Array.isArray(data.items) ? data.items : []);
      setTotal(Number(data.total) || 0);
    } catch (e) {
      setListError(String(e.message || e));
    } finally {
      setLoadingExpenses(false);
    }
  }, [page, perPage]);

  const loadMonthlyReport = useCallback(async () => {
    if (!isPeriodValid) {
      setReportError("Enter a valid year (1900–2100) and month (1–12).");
      return;
    }
    setReportError("");
    try {
      const r = await fetch(
        `${API}/reports/monthly?year=${parsedYear}&month=${parsedMonth}`
      );
      const data = await r.json().catch(() => null);
      if (!r.ok || !data) {
        throw new Error((data && data.error) || "Failed to load monthly report");
      }
      const chartRows = Array.isArray(data.category_totals_for_chart)
        ? data.category_totals_for_chart.map((row) => ({
            name: row.name,
            value: Number(row.value ?? row.amt ?? 0),
          }))
        : [];
      setMonthlyByCat(chartRows);
      const computedTotal =
        data.total !== undefined
          ? Number(data.total)
          : chartRows.reduce((sum, row) => sum + row.value, 0);
      setMonthlyTotal(Number.isFinite(computedTotal) ? computedTotal : 0);
    } catch (e) {
      setReportError(String(e.message || e));
    }
  }, [isPeriodValid, parsedYear, parsedMonth]);

  const loadTrend = useCallback(async () => {
    setChartError("");
    try {
      const r = await fetch(`${API}/reports/monthly-trend`);
      const data = await r.json().catch(() => null);
      if (!r.ok || !data) {
        throw new Error((data && data.error) || "Failed to load monthly trend");
      }
      const rawRows = Array.isArray(data.monthly_series)
        ? data.monthly_series
        : Array.isArray(data.trend_rows)
          ? data.trend_rows
          : null;
      if (!rawRows) {
        throw new Error("Invalid monthly trend response format");
      }
      const series = rawRows.map((row) => ({
        month: row.month ?? row.period,
        total: Number(row.total ?? row.spend ?? 0),
      }));
      setTrendData(series);
    } catch (e) {
      setChartError(String(e.message || e));
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    loadMonthlyReport();
  }, [loadMonthlyReport]);

  useEffect(() => {
    loadTrend();
  }, [loadTrend]);

  const addCategory = async (e) => {
    e.preventDefault();
    setCatError("");
    const trimmed = catName.trim();
    if (!trimmed) {
      setCatError("Category name is required.");
      return;
    }
    setSubmittingCat(true);
    try {
      const r = await fetch(`${API}/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setCatError(j.error || "Failed to add category");
        return;
      }
      setCatName("");
      await loadCategories();
      if (j.id && !form.category_id) {
        setForm((f) => ({ ...f, category_id: String(j.id) }));
      }
    } catch (err) {
      setCatError(String(err.message || err));
    } finally {
      setSubmittingCat(false);
    }
  };

  const removeCategory = async (id) => {
    setCatError("");
    setDeletingCategoryId(id);
    try {
      const r = await fetch(`${API}/categories/${id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setCatError(j.error || "Failed to delete category");
        return;
      }
      if (String(form.category_id) === String(id)) {
        setForm((f) => ({ ...f, category_id: "" }));
      }
      await loadCategories();
    } catch (err) {
      setCatError(String(err.message || err));
    } finally {
      setDeletingCategoryId(null);
    }
  };

  const addExpense = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!form.category_id) {
      setFormError("Please select a category.");
      return;
    }
    const parsedAmount = Number(form.amount);
    if (!form.amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Enter a valid positive amount.");
      return;
    }
    const dateStr = form.expense_date || getTodayLocalISO();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      setFormError("Enter a valid date (YYYY-MM-DD).");
      return;
    }

    setSubmittingExpense(true);
    try {
      const r = await fetch(`${API}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: Number(form.category_id),
          amount: parsedAmount,
          description: form.description.trim(),
          expense_date: dateStr,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setFormError(j.error || "Failed to add expense");
        return;
      }
      setForm((f) => ({
        ...f,
        amount: "",
        description: "",
        expense_date: dateStr,
      }));
      if (page !== 1) {
        setPage(1);
      } else {
        await loadExpenses();
      }
      await Promise.all([loadMonthlyReport(), loadTrend()]);
    } catch (err) {
      setFormError(String(err.message || err));
    } finally {
      setSubmittingExpense(false);
    }
  };

  const removeExpense = async (id) => {
    setListError("");
    setDeletingExpenseId(id);
    try {
      const r = await fetch(`${API}/expenses/${id}`, { method: "DELETE" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setListError(j.error || "Failed to delete expense");
        return;
      }
      if (expenses.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await loadExpenses();
      }
      await Promise.all([loadMonthlyReport(), loadTrend()]);
    } catch (err) {
      setListError(String(err.message || err));
    } finally {
      setDeletingExpenseId(null);
    }
  };

  const pageTotal = expenses.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );
  const totalPages = Math.max(1, Math.ceil(total / perPage));

  return (
    <>
      <h1>Personal expense tracker</h1>

      <div className="card">
        <h2>Categories</h2>
        <form onSubmit={addCategory} className="row">
          <div>
            <label htmlFor="category-name">Name</label>
            <input
              id="category-name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Food"
              maxLength={128}
            />
          </div>
          <button type="submit" disabled={submittingCat}>
            {submittingCat ? "Adding..." : "Add category"}
          </button>
        </form>
        {catError && <div className="error">{catError}</div>}
        {categories.length === 0 ? (
          <p className="muted">No categories yet.</p>
        ) : (
          <div className="cat-list">
            {categories.map((c) => (
              <span key={c.id} className="cat-pill">
                <span>{c.name}</span>
                <button
                  type="button"
                  className="cat-remove"
                  aria-label={`Delete category ${c.name}`}
                  title={`Delete ${c.name}`}
                  disabled={deletingCategoryId === c.id}
                  onClick={() => removeCategory(c.id)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2>Add expense</h2>
        <form onSubmit={addExpense} noValidate>
          <div className="row">
            <div>
              <label htmlFor="expense-category">Category</label>
              <select
                id="expense-category"
                value={form.category_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category_id: e.target.value }))
                }
              >
                <option value="">—</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="expense-amount">Amount</label>
              <input
                id="expense-amount"
                type="text"
                inputMode="decimal"
                value={form.amount}
                onChange={(e) =>
                  setForm((f) => ({ ...f, amount: e.target.value }))
                }
                placeholder="12.50"
              />
            </div>
            <div>
              <label htmlFor="expense-date">Date</label>
              <input
                id="expense-date"
                type="date"
                value={form.expense_date}
                onChange={(e) =>
                  setForm((f) => ({ ...f, expense_date: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="row">
            <div style={{ flex: 1, maxWidth: "100%" }}>
              <label htmlFor="expense-description">Description</label>
              <input
                id="expense-description"
                style={{ maxWidth: "100%" }}
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
                placeholder="Optional"
                maxLength={512}
              />
            </div>
            <button type="submit" disabled={submittingExpense}>
              {submittingExpense ? "Saving..." : "Add expense"}
            </button>
          </div>
        </form>
        {formError && <div className="error">{formError}</div>}
      </div>

      <div className="card">
        <h2>
          Reporting — {isPeriodValid ? `${parsedYear}-${String(parsedMonth).padStart(2, "0")}` : "Invalid period"}
        </h2>
        <div className="row">
          <div>
            <label htmlFor="report-year">Year</label>
            <input
              id="report-year"
              type="number"
              min={1900}
              max={2100}
              value={yearInput}
              onChange={(e) => setYearInput(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="report-month">Month</label>
            <input
              id="report-month"
              type="number"
              min={1}
              max={12}
              value={monthInput}
              onChange={(e) => setMonthInput(e.target.value)}
            />
          </div>
        </div>
        <div className="summary-row">
          <p className="muted">
            Sum on this page: <strong>{formatAmount(pageTotal)}</strong>
          </p>
          <p className="muted">
            Monthly total: <strong>{formatAmount(monthlyTotal)}</strong>
          </p>
        </div>
        {reportError && <div className="error">{reportError}</div>}
        {!reportError && monthlyByCat.length === 0 ? (
          <p className="muted">No expenses recorded for this month.</p>
        ) : (
          !reportError && (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyByCat}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#38444d" />
                  <XAxis dataKey="name" stroke="#8b98a5" />
                  <YAxis stroke="#8b98a5" />
                  <Tooltip
                    formatter={(val) => formatAmount(val)}
                    contentStyle={{
                      background: "#1a1f26",
                      border: "1px solid #38444d",
                    }}
                  />
                  <Bar dataKey="value" fill="#1d9bf0" name="Total" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        )}
      </div>

      <div className="card">
        <h2>Monthly trend (6 months)</h2>
        {chartError && <div className="error">{chartError}</div>}
        {!chartError && (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trendData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#38444d" />
                <XAxis dataKey="month" stroke="#8b98a5" />
                <YAxis stroke="#8b98a5" />
                <Tooltip
                  formatter={(val) => formatAmount(val)}
                  contentStyle={{
                    background: "#1a1f26",
                    border: "1px solid #38444d",
                  }}
                />
                <Bar dataKey="total" fill="#7856ff" name="Spend" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Expenses (paginated)</h2>
        {listError && <div className="error">{listError}</div>}
        {loadingExpenses ? (
          <p className="muted">Loading expenses...</p>
        ) : expenses.length === 0 ? (
          <p className="muted">No expenses yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Note</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td>{e.expense_date}</td>
                    <td>{e.category_name}</td>
                    <td>{formatAmount(e.amount)}</td>
                    <td>{e.description}</td>
                    <td>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`Delete expense ${e.category_name} ${formatAmount(e.amount)}`}
                        disabled={deletingExpenseId === e.id}
                        onClick={() => removeExpense(e.id)}
                      >
                        {deletingExpenseId === e.id ? "Deleting..." : "Delete"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="pager">
          <button
            type="button"
            className="ghost"
            disabled={page <= 1 || loadingExpenses}
            onClick={() => setPage((p) => p - 1)}
          >
            Prev
          </button>
          <span className="muted">
            Page {page} / {totalPages} (total {total})
          </span>
          <button
            type="button"
            className="ghost"
            disabled={page >= totalPages || loadingExpenses}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </>
  );
}

export default App;
