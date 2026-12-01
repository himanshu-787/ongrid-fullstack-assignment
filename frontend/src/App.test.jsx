import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach } from "vitest";
import App from "./App.jsx";

function mockJson(data, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  });
}

describe("Personal Expense Tracker App", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders numeric page total, monthly total, pagination Math.ceil, and charts without errors", async () => {
    global.fetch = vi.fn((url) => {
      if (url.startsWith("/api/categories")) {
        return mockJson([
          { id: 1, name: "Food" },
          { id: 2, name: "Travel" },
        ]);
      }
      if (url.startsWith("/api/expenses")) {
        return mockJson({
          items: [
            {
              id: 10,
              category_id: 1,
              category_name: "Food",
              amount: 12.5,
              description: "Lunch",
              expense_date: "2026-12-01",
            },
            {
              id: 9,
              category_id: 2,
              category_name: "Travel",
              amount: 25.0,
              description: "Metro",
              expense_date: "2026-12-01",
            },
          ],
          page: 1,
          per_page: 10,
          total: 11,
        });
      }
      if (url.startsWith("/api/reports/monthly?")) {
        return mockJson({
          year: 2026,
          month: 12,
          total: 37.5,
          category_totals_for_chart: [
            { name: "Travel", value: 25.0 },
            { name: "Food", value: 12.5 },
          ],
        });
      }
      if (url.startsWith("/api/reports/monthly-trend")) {
        return mockJson({
          monthly_series: [
            { month: "2026-07", total: 0 },
            { month: "2026-08", total: 0 },
            { month: "2026-09", total: 0 },
            { month: "2026-10", total: 0 },
            { month: "2026-11", total: 0 },
            { month: "2026-12", total: 37.5 },
          ],
        });
      }
      return mockJson({}, 404);
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Lunch")).toBeInTheDocument();
    });

    // Numeric sum (not "012.5025.00")
    expect(screen.getByText(/Sum on this page:/i)).toHaveTextContent("37.50");
    expect(screen.getByText(/Monthly total:/i)).toHaveTextContent("37.50");
    // Pagination uses Math.ceil(11 / 10) = 2, so Next button is enabled
    expect(screen.getByText(/Page 1 \/ 2 \(total 11\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("validates empty expense form and invalid period inputs client-side", async () => {
    const user = userEvent.setup();
    global.fetch = vi.fn((url) => {
      if (url.startsWith("/api/categories")) {
        return mockJson([{ id: 1, name: "Food" }]);
      }
      if (url.startsWith("/api/expenses")) {
        return mockJson({ items: [], page: 1, per_page: 10, total: 0 });
      }
      if (url.startsWith("/api/reports/monthly?")) {
        return mockJson({
          year: 2026,
          month: 12,
          total: 0,
          category_totals_for_chart: [],
        });
      }
      if (url.startsWith("/api/reports/monthly-trend")) {
        return mockJson({ monthly_series: [] });
      }
      return mockJson({}, 404);
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add expense" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(screen.getByText("Please select a category.")).toBeInTheDocument();

    const monthInput = screen.getByLabelText("Month");
    await user.clear(monthInput);
    await user.type(monthInput, "0");
    expect(
      screen.getByText("Enter a valid year (1900–2100) and month (1–12).")
    ).toBeInTheDocument();
  });

  it("submits a new expense and deletes an expense", async () => {
    const user = userEvent.setup();
    let expensesList = [];

    global.fetch = vi.fn((url, options = {}) => {
      if (url.startsWith("/api/categories")) {
        return mockJson([{ id: 1, name: "Food" }]);
      }
      if (url.startsWith("/api/expenses") && options.method === "POST") {
        const body = JSON.parse(options.body);
        const created = {
          id: 42,
          category_id: body.category_id,
          category_name: "Food",
          amount: body.amount,
          description: body.description,
          expense_date: body.expense_date,
        };
        expensesList = [created];
        return mockJson(created, 201);
      }
      if (url.startsWith("/api/expenses/42") && options.method === "DELETE") {
        expensesList = [];
        return mockJson({ ok: true });
      }
      if (url.startsWith("/api/expenses")) {
        return mockJson({
          items: expensesList,
          page: 1,
          per_page: 10,
          total: expensesList.length,
        });
      }
      if (url.startsWith("/api/reports/monthly?")) {
        return mockJson({
          year: 2026,
          month: 12,
          total: expensesList.reduce((s, e) => s + e.amount, 0),
          category_totals_for_chart: [],
        });
      }
      if (url.startsWith("/api/reports/monthly-trend")) {
        return mockJson({ monthly_series: [] });
      }
      return mockJson({}, 404);
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("option", { name: "Food" })).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText("Category"), "1");
    await user.type(screen.getByLabelText("Amount"), "19.95");
    await user.type(screen.getByLabelText("Description"), "Dinner");
    await user.click(screen.getByRole("button", { name: "Add expense" }));

    await waitFor(() => {
      expect(screen.getByText("Dinner")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Delete expense Food 19\.95/i }));

    await waitFor(() => {
      expect(screen.queryByText("Dinner")).not.toBeInTheDocument();
    });
  });
});
