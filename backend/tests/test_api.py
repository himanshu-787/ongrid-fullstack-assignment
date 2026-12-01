from datetime import date
import os
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["SKIP_APP_AUTO_CREATE"] = "1"

from app import create_app  # noqa: E402
from config import _build_mysql_uri  # noqa: E402
from models import db  # noqa: E402


@pytest.fixture()
def client():
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "CORS_ORIGINS": ["http://localhost:5173"],
        }
    )
    with app.test_client() as test_client:
        yield test_client
    with app.app_context():
        db.session.remove()
        db.drop_all()


def test_health_endpoint(client):
    root_res = client.get("/")
    assert root_res.status_code == 200
    assert root_res.get_json()["service"] == "Expense Tracker API"

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json() == {"status": "ok"}


def test_mysql_uri_escapes_special_characters(monkeypatch):
    monkeypatch.setenv("MYSQL_USER", "user@name")
    monkeypatch.setenv("MYSQL_PASSWORD", "p@ss:w#rd/1%")
    monkeypatch.setenv("MYSQL_HOST", "127.0.0.1")
    monkeypatch.setenv("MYSQL_PORT", "3306")
    monkeypatch.setenv("MYSQL_DATABASE", "expense_tracker")
    uri = _build_mysql_uri()
    assert "user%40name:p%40ss%3Aw%23rd%2F1%25@127.0.0.1:3306/expense_tracker" in uri


def test_categories_crud_and_validation(client):
    res = client.post("/api/categories", json={"name": "   "})
    assert res.status_code == 400

    res = client.post("/api/categories", json={"name": "  Food  "})
    assert res.status_code == 201
    created = res.get_json()
    assert created["name"] == "Food"

    # Case-insensitive duplicate check
    dup = client.post("/api/categories", json={"name": "food"})
    assert dup.status_code == 409

    listed = client.get("/api/categories").get_json()
    assert [c["name"] for c in listed] == ["Food"]


def test_delete_category_protects_active_and_cleans_soft_deleted(client):
    cat_id = client.post("/api/categories", json={"name": "Travel"}).get_json()["id"]
    exp_res = client.post(
        "/api/expenses",
        json={
            "category_id": cat_id,
            "amount": 25.5,
            "description": "Bus",
            "expense_date": "2026-12-01",
        },
    )
    assert exp_res.status_code == 201
    exp_id = exp_res.get_json()["id"]

    # Active expense blocks category deletion with 409 instead of FK IntegrityError 500
    blocked = client.delete(f"/api/categories/{cat_id}")
    assert blocked.status_code == 409

    # Soft-delete the expense, then category deletion succeeds without FK error
    assert client.delete(f"/api/expenses/{exp_id}").status_code == 200
    deleted = client.delete(f"/api/categories/{cat_id}")
    assert deleted.status_code == 200
    assert deleted.get_json() == {"ok": True}
    assert client.get("/api/categories").get_json() == []


def test_expense_validation_rejects_malformed_inputs(client):
    cat_id = client.post("/api/categories", json={"name": "Bills"}).get_json()["id"]

    bad_payloads = [
        {"category_id": "abc", "amount": 10, "expense_date": "2026-12-01"},
        {"category_id": 9999, "amount": 10, "expense_date": "2026-12-01"},
        {"category_id": cat_id, "amount": "abc", "expense_date": "2026-12-01"},
        {"category_id": cat_id, "amount": -5, "expense_date": "2026-12-01"},
        {"category_id": cat_id, "amount": 0, "expense_date": "2026-12-01"},
        {"category_id": cat_id, "amount": 10.123, "expense_date": "2026-12-01"},
        {"category_id": cat_id, "amount": 10, "expense_date": "2026-02-30"},
        {"category_id": cat_id, "amount": 10, "expense_date": "not-a-date"},
    ]
    for payload in bad_payloads:
        res = client.post("/api/expenses", json=payload)
        assert res.status_code == 400, f"Expected 400 for {payload}, got {res.status_code}"


def test_expenses_pagination_and_soft_delete_filtering(client):
    cat_id = client.post("/api/categories", json={"name": "Misc"}).get_json()["id"]

    # Create 11 expenses so page 1 has 10 and page 2 has 1
    ids = []
    for i in range(1, 12):
        res = client.post(
            "/api/expenses",
            json={
                "category_id": cat_id,
                "amount": i * 1.5,
                "description": f"Item {i}",
                "expense_date": f"2026-12-{i:02d}",
            },
        )
        assert res.status_code == 201
        data = res.get_json()
        assert isinstance(data["amount"], float)
        ids.append(data["id"])

    # Soft-delete the newest item (#11)
    assert client.delete(f"/api/expenses/{ids[-1]}").status_code == 200
    # Second delete returns 404
    assert client.delete(f"/api/expenses/{ids[-1]}").status_code == 404

    page1 = client.get("/api/expenses?page=1&per_page=10").get_json()
    assert page1["total"] == 10
    assert len(page1["items"]) == 10
    assert page1["items"][0]["description"] == "Item 10"
    assert all(item["id"] != ids[-1] for item in page1["items"])

    # Non-dict JSON payloads return 400 cleanly instead of AttributeError 500
    assert client.post("/api/categories", json=["Food"]).status_code == 400
    assert client.post("/api/expenses", json=["bad"]).status_code == 400

    # Invalid pagination parameters return 400
    assert client.get("/api/expenses?page=0").status_code == 400
    assert client.get("/api/expenses?page=abc").status_code == 400


def test_monthly_and_trend_reports(client):
    food_id = client.post("/api/categories", json={"name": "Food"}).get_json()["id"]
    travel_id = client.post("/api/categories", json={"name": "Travel"}).get_json()["id"]

    today = date.today()
    today_str = today.isoformat()

    # Use 0.10 + 0.20 to verify decimal accuracy (0.30, no float drift)
    client.post(
        "/api/expenses",
        json={"category_id": food_id, "amount": "0.10", "expense_date": today_str},
    )
    client.post(
        "/api/expenses",
        json={"category_id": food_id, "amount": "0.20", "expense_date": today_str},
    )
    deleted_id = client.post(
        "/api/expenses",
        json={"category_id": food_id, "amount": "99.00", "expense_date": today_str},
    ).get_json()["id"]
    client.delete(f"/api/expenses/{deleted_id}")

    client.post(
        "/api/expenses",
        json={"category_id": travel_id, "amount": "15.50", "expense_date": today_str},
    )

    # Invalid period params return 400 instead of 500
    assert client.get("/api/reports/monthly?year=2026&month=0").status_code == 400
    assert client.get("/api/reports/monthly?year=2026&month=13").status_code == 400
    assert client.get("/api/reports/monthly?year=1800&month=1").status_code == 400

    monthly = client.get(
        f"/api/reports/monthly?year={today.year}&month={today.month}"
    ).get_json()
    assert monthly["total"] == 15.8
    assert monthly["category_totals_for_chart"] == [
        {"name": "Travel", "value": 15.5},
        {"name": "Food", "value": 0.3},
    ]

    trend = client.get("/api/reports/monthly-trend").get_json()
    assert "monthly_series" in trend
    assert len(trend["monthly_series"]) == 6
    current_bucket = trend["monthly_series"][-1]
    assert current_bucket == {
        "month": f"{today.year}-{today.month:02d}",
        "total": 15.8,
    }
