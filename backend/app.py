"""
Expense Tracker API — Flask + MySQL.
"""
from calendar import monthrange
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
import os

from flask import Flask, jsonify, request
from flask_cors import CORS
from sqlalchemy import func, text

from config import Config
from models import Category, Expense, db

MAX_EXPENSE_AMOUNT = Decimal("9999999999.99")


def _json_object():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _parse_positive_int(raw_value, field_name, default=None, max_value=None):
    if raw_value is None:
        return default
    if isinstance(raw_value, bool):
        raise ValueError(f"{field_name} must be a positive integer")
    try:
        parsed = int(raw_value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{field_name} must be an integer") from exc
    if parsed < 1:
        raise ValueError(f"{field_name} must be at least 1")
    if max_value is not None:
        parsed = min(parsed, max_value)
    return parsed


def _parse_amount(raw_amount):
    if raw_amount is None or isinstance(raw_amount, bool):
        raise ValueError("amount is required")
    text_val = str(raw_amount).strip()
    if not text_val:
        raise ValueError("amount is required")
    try:
        dec = Decimal(text_val)
    except InvalidOperation as exc:
        raise ValueError("amount must be a valid number") from exc
    if not dec.is_finite():
        raise ValueError("amount must be a finite number")
    if dec <= Decimal("0"):
        raise ValueError("amount must be greater than 0")
    if dec > MAX_EXPENSE_AMOUNT:
        raise ValueError("amount exceeds maximum allowed limit")
    if dec.as_tuple().exponent < -2:
        raise ValueError("amount supports at most 2 decimal places")
    return dec.quantize(Decimal("0.01"))


def _parse_expense_date(raw_date):
    if not isinstance(raw_date, str):
        raise ValueError("expense_date must be a YYYY-MM-DD string")
    cleaned = raw_date.strip()
    if len(cleaned) != 10:
        raise ValueError("expense_date must use YYYY-MM-DD format")
    try:
        return datetime.strptime(cleaned, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError("expense_date is not a valid calendar date") from exc


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    db.init_app(app)
    CORS(
        app,
        resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", ["*"])}},
    )

    if not app.config.get("SKIP_DB_INIT"):
        with app.app_context():
            db.create_all()

    @app.errorhandler(404)
    def handle_not_found(_err):
        return jsonify({"error": "resource not found"}), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_err):
        return jsonify({"error": "method not allowed"}), 405

    @app.errorhandler(500)
    def handle_internal_error(_err):
        db.session.rollback()
        return jsonify({"error": "internal server error"}), 500

    @app.route("/", methods=["GET"])
    def index():
        return jsonify(
            {
                "service": "Expense Tracker API",
                "status": "running",
                "health": "/api/health",
                "endpoints": [
                    "/api/categories",
                    "/api/expenses",
                    "/api/reports/monthly",
                    "/api/reports/monthly-trend",
                ],
            }
        )

    @app.route("/api/health", methods=["GET"])
    def health():
        db.session.execute(text("SELECT 1"))
        return jsonify({"status": "ok"})

    @app.route("/api/categories", methods=["GET"])
    def list_categories():
        rows = Category.query.order_by(Category.name.asc()).all()
        return jsonify([{"id": c.id, "name": c.name} for c in rows])

    @app.route("/api/categories", methods=["POST"])
    def create_category():
        data = _json_object()
        raw_name = data.get("name")
        if not isinstance(raw_name, str):
            return jsonify({"error": "name required"}), 400
        name = raw_name.strip()
        if not name:
            return jsonify({"error": "name required"}), 400
        if len(name) > 128:
            return jsonify({"error": "name must be 128 characters or fewer"}), 400
        existing = Category.query.filter(
            func.lower(Category.name) == name.lower()
        ).first()
        if existing:
            return jsonify({"error": "category already exists"}), 409
        category = Category(name=name)
        db.session.add(category)
        db.session.commit()
        return jsonify({"id": category.id, "name": category.name}), 201

    @app.route("/api/categories/<int:cid>", methods=["DELETE"])
    def delete_category(cid):
        category = db.session.get(Category, cid)
        if not category:
            return jsonify({"error": "not found"}), 404
        active_count = Expense.query.filter_by(
            category_id=cid, is_deleted=0
        ).count()
        if active_count > 0:
            return (
                jsonify(
                    {
                        "error": "Cannot delete category with active expenses. Delete its expenses first."
                    }
                ),
                409,
            )
        # Clean up soft-deleted historical rows before removing parent category to satisfy FK constraints.
        Expense.query.filter_by(category_id=cid, is_deleted=1).delete()
        db.session.delete(category)
        db.session.commit()
        return jsonify({"ok": True})

    @app.route("/api/expenses", methods=["GET"])
    def list_expenses():
        try:
            page = _parse_positive_int(
                request.args.get("page"), "page", default=1
            )
            per_page = _parse_positive_int(
                request.args.get("per_page"),
                "per_page",
                default=10,
                max_value=50,
            )
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

        offset = (page - 1) * per_page
        active_query = Expense.query.filter(Expense.is_deleted == 0)
        rows = (
            active_query.order_by(Expense.expense_date.desc(), Expense.id.desc())
            .offset(offset)
            .limit(per_page)
            .all()
        )
        total = active_query.count()
        return jsonify(
            {
                "items": [
                    {
                        "id": e.id,
                        "category_id": e.category_id,
                        "category_name": e.category.name if e.category else "",
                        "amount": round(float(e.amount), 2),
                        "description": e.description or "",
                        "expense_date": (
                            e.expense_date.isoformat() if e.expense_date else None
                        ),
                    }
                    for e in rows
                ],
                "page": page,
                "per_page": per_page,
                "total": total,
            }
        )

    @app.route("/api/expenses", methods=["POST"])
    def create_expense():
        data = _json_object()
        raw_cat_id = data.get("category_id")
        raw_amount = data.get("amount")
        raw_desc = data.get("description") or ""
        raw_date = data.get("expense_date")

        if raw_cat_id is None or raw_amount is None or not raw_date:
            return (
                jsonify({"error": "category_id, amount, expense_date required"}),
                400,
            )

        try:
            cid = _parse_positive_int(raw_cat_id, "category_id")
            amount_dec = _parse_amount(raw_amount)
            parsed_date = _parse_expense_date(raw_date)
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

        if not isinstance(raw_desc, str):
            return jsonify({"error": "description must be a string"}), 400
        description = raw_desc.strip()[:512]

        category = db.session.get(Category, cid)
        if not category:
            return jsonify({"error": "invalid category"}), 400

        expense = Expense(
            category_id=cid,
            amount=amount_dec,
            description=description,
            expense_date=parsed_date,
        )
        db.session.add(expense)
        db.session.commit()
        return (
            jsonify(
                {
                    "id": expense.id,
                    "category_id": expense.category_id,
                    "category_name": category.name,
                    "amount": round(float(expense.amount), 2),
                    "description": expense.description,
                    "expense_date": expense.expense_date.isoformat(),
                }
            ),
            201,
        )

    @app.route("/api/expenses/<int:eid>", methods=["DELETE"])
    def delete_expense(eid):
        expense = db.session.get(Expense, eid)
        if not expense or expense.is_deleted == 1:
            return jsonify({"error": "not found"}), 404
        expense.is_deleted = 1
        db.session.commit()
        return jsonify({"ok": True})

    @app.route("/api/reports/monthly", methods=["GET"])
    def report_monthly():
        today = date.today()
        try:
            year = _parse_positive_int(
                request.args.get("year"), "year", default=today.year
            )
            month = _parse_positive_int(
                request.args.get("month"), "month", default=today.month
            )
        except ValueError as err:
            return jsonify({"error": str(err)}), 400

        if year < 1900 or year > 2100:
            return jsonify({"error": "year must be between 1900 and 2100"}), 400
        if month < 1 or month > 12:
            return jsonify({"error": "month must be between 1 and 12"}), 400

        start = date(year, month, 1)
        last_day = monthrange(year, month)[1]
        end = date(year, month, last_day)

        aggregated = (
            db.session.query(
                Category.id,
                Category.name,
                func.sum(Expense.amount).label("total"),
            )
            .join(Expense, Expense.category_id == Category.id)
            .filter(
                Expense.expense_date >= start,
                Expense.expense_date <= end,
                Expense.is_deleted == 0,
            )
            .group_by(Category.id, Category.name)
            .order_by(func.sum(Expense.amount).desc(), Category.name.asc())
            .all()
        )

        series = []
        grand_total = Decimal("0.00")
        for cat_id, cat_name, cat_sum in aggregated:
            dec_total = Decimal(str(cat_sum or 0)).quantize(Decimal("0.01"))
            grand_total += dec_total
            series.append(
                {
                    "category_id": cat_id,
                    "category_name": cat_name,
                    "total": float(dec_total),
                }
            )

        return jsonify(
            {
                "year": year,
                "month": month,
                "total": float(grand_total),
                "by_category": series,
                "category_totals_for_chart": [
                    {"name": item["category_name"], "value": item["total"]}
                    for item in series
                ],
            }
        )

    @app.route("/api/reports/monthly-trend", methods=["GET"])
    def report_monthly_trend():
        now = date.today()
        months = []
        for i in range(5, -1, -1):
            total_months = now.year * 12 + now.month - 1 - i
            y, m = total_months // 12, total_months % 12 + 1
            months.append((y, m))

        first_y, first_m = months[0]
        last_y, last_m = months[-1]
        range_start = date(first_y, first_m, 1)
        range_end = date(last_y, last_m, monthrange(last_y, last_m)[1])

        rows = Expense.query.filter(
            Expense.expense_date >= range_start,
            Expense.expense_date <= range_end,
            Expense.is_deleted == 0,
        ).all()

        totals_by_month = {ym: Decimal("0.00") for ym in months}
        for exp in rows:
            ym = (exp.expense_date.year, exp.expense_date.month)
            if ym in totals_by_month:
                totals_by_month[ym] += Decimal(str(exp.amount))

        monthly_series = [
            {
                "month": f"{y}-{m:02d}",
                "total": float(totals_by_month[(y, m)].quantize(Decimal("0.01"))),
            }
            for y, m in months
        ]
        return jsonify({"monthly_series": monthly_series})

    return app


if __name__ == "__main__":
    application = create_app()
    application.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", "5001")),
        debug=application.config.get("DEBUG", False),
    )
else:
    if os.getenv("SKIP_APP_AUTO_CREATE") != "1":
        app = create_app()
