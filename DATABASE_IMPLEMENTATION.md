# Database Implementation

## Database Engine
MySQL 8.0 (`MySQL80`), connected via SQLAlchemy + PyMySQL + `cryptography`.

## Schema Changes ([`backend/schema.sql`](backend/schema.sql) & [`backend/models.py`](backend/models.py))
1. **Corrected Monetary Column Type (`BUG-03`):**
   - Changed `expense.amount` from `VARCHAR(32)` / `db.String(32)` to `DECIMAL(12, 2)` / `db.Numeric(12, 2)`.
   - Prevents non-numeric string persistence, eliminates floating-point rounding drift in SQL `SUM(...)`, and ensures consistent numeric JSON responses.
2. **Enforced Soft-Delete Default & Nullability:**
   - Updated `expense.is_deleted` to `TINYINT(1) NOT NULL DEFAULT 0`.
3. **Added Reporting & Foreign-Key Indexes (`CQ-02`):**
   - `idx_expense_deleted_date (is_deleted, expense_date)`: Speeds up monthly category reports, 6-month trend range queries, and active expense pagination.
   - `idx_expense_category (category_id)`: Explicit index supporting foreign-key checks and category aggregations.
4. **Foreign Key Integrity (`BUG-08`):**
   - Preserved `FOREIGN KEY (category_id) REFERENCES category(id)` (`fk_expense_category`) and handled deletion cleanly in `DELETE /api/categories/<cid>` (rejecting active expenses with `409`, removing only soft-deleted historical child rows before deleting the category).
5. **Removed Deprecated Timestamp Call (`CQ-01`):**
   - Replaced `datetime.utcnow` in `models.py` with `_utc_now_naive()` using `datetime.now(timezone.utc).replace(tzinfo=None)`.

## Migration Note for Pre-Existing Databases
If migrating an existing `expense_tracker` database that still has `amount VARCHAR(32)`:
```sql
ALTER TABLE expense MODIFY COLUMN amount DECIMAL(12, 2) NOT NULL;
ALTER TABLE expense MODIFY COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0;
CREATE INDEX idx_expense_deleted_date ON expense (is_deleted, expense_date);
```
