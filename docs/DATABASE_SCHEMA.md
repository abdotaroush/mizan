# Database schema

**Status: design only. Nothing below is implemented yet** (Phase 3). This is the device SQLite schema. The future server
database (PostgreSQL) is separate and will be designed in Phase 5.

## Conventions

| Rule      | Detail                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------- |
| Ids       | UUID text, generated on the device                                                                                  |
| Money     | `INTEGER` minor units, see DECISIONS D-004; currency lives on the account                                           |
| Dates     | `occurred_on` is a local `YYYY-MM-DD` string; `created_at` / `updated_at` / `deleted_at` are UTC epoch milliseconds |
| Deletes   | Soft delete via `deleted_at` so future sync can propagate tombstones                                                |
| Integrity | `PRAGMA foreign_keys = ON`, CHECK constraints, versioned migrations, multi-row writes inside one DB transaction     |
| Sync      | `sync_state` is `local_only` until sync exists                                                                      |

## MVP tables

```sql
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('cash', 'bank', 'wallet')),
  currency TEXT NOT NULL,
  opening_balance_minor INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  sync_state TEXT NOT NULL DEFAULT 'local_only'
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
  icon TEXT,
  color TEXT,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  sync_state TEXT NOT NULL DEFAULT 'local_only'
);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 10000000000000),
  account_id TEXT NOT NULL REFERENCES accounts (id),
  transfer_account_id TEXT REFERENCES accounts (id),
  category_id TEXT REFERENCES categories (id),
  occurred_on TEXT NOT NULL CHECK (occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  sync_state TEXT NOT NULL DEFAULT 'local_only',
  CHECK (
    (kind = 'transfer' AND transfer_account_id IS NOT NULL AND transfer_account_id <> account_id AND category_id IS NULL)
    OR (kind <> 'transfer' AND transfer_account_id IS NULL AND category_id IS NOT NULL)
  )
);

CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES categories (id),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  effective_from TEXT NOT NULL CHECK (effective_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  sync_state TEXT NOT NULL DEFAULT 'local_only'
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX idx_transactions_date ON transactions (occurred_on) WHERE deleted_at IS NULL;
CREATE INDEX idx_transactions_account_date ON transactions (account_id, occurred_on) WHERE deleted_at IS NULL;
CREATE INDEX idx_transactions_category_date ON transactions (category_id, occurred_on) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_budgets_scope_start ON budgets (COALESCE(category_id, ''), effective_from) WHERE deleted_at IS NULL;
```

## Design notes

| Topic           | Decision                                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Balances        | Never stored. Derived: opening balance + income - expense +/- transfers, so edits and deletes cannot leave stale totals              |
| Transfers       | One row, two accounts, no category; excluded from income and expense totals; net worth unchanged by construction                     |
| Budgets         | A budget applies from `effective_from` until superseded; `category_id` NULL means the overall monthly budget; history comes for free |
| Currency        | A transfer must be between accounts of the same currency (enforced in the service layer; no conversion in the MVP)                   |
| Opening balance | Held on the account; zero allowed there only                                                                                         |

## Post-MVP (not designed in detail)

Refunds (link to the original expense), pending status, recurring templates, savings goals.
