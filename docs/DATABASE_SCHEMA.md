# Database schema

**Status: implemented** in `apps/mobile/src/data/migrations.ts` (migration version 1). That file is the source of truth;
the SQL below is generated from it. This is the on-device SQLite schema. The future server database (PostgreSQL) is a
separate design for Phase 5.

## Conventions

| Rule      | Detail                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Ids       | UUID v4 text, generated on the device (`expo-crypto`)                                                                                  |
| Money     | `INTEGER` minor units; currency lives on the account (D-004)                                                                           |
| Dates     | `occurred_on` is a local `YYYY-MM-DD` string; `created_at` / `updated_at` / `deleted_at` are UTC epoch milliseconds                    |
| Deletes   | Soft delete via `deleted_at` (tombstones, ready for sync). Nothing is hard-deleted except by "delete all data" and restore             |
| Integrity | `PRAGMA foreign_keys = ON`, CHECK constraints, versioned migrations, each migration and each multi-row write inside one DB transaction |
| Sync      | `sync_state` is `local_only`; no sync engine exists yet                                                                                |

## Schema (migration 1)

```sql
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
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
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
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
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0 AND amount_minor <= 10000000000000),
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

CREATE INDEX idx_transactions_transfer_account ON transactions (transfer_account_id) WHERE deleted_at IS NULL AND transfer_account_id IS NOT NULL;

CREATE INDEX idx_transactions_category_date ON transactions (category_id, occurred_on) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX idx_budgets_scope_start ON budgets (COALESCE(category_id, ''), effective_from) WHERE deleted_at IS NULL;
```

## Design notes

| Topic            | Decision                                                                                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Balances         | Never stored. Derived on read: opening balance + income - expense, minus outgoing and plus incoming transfers, so edits and deletes cannot leave stale totals                                        |
| Transfers        | One row, two accounts, no category; excluded from income and expense totals; net worth unchanged by construction. Same-currency only (enforced in the repository)                                    |
| Budgets          | A row applies from `effective_from` until a later row supersedes it. `category_id` NULL is the overall monthly budget. An amount of 0 means "cleared from this date". History is therefore preserved |
| Categories       | Defaults cannot be deleted. Custom categories are soft-deleted; old transactions keep displaying the name, and their budgets are removed                                                             |
| Accounts         | Deletable only if they have no active transactions and are not the last account                                                                                                                      |
| Currency         | Accounts carry a currency. The UI creates accounts only in the main currency; reports and the dashboard filter by it                                                                                 |
| Defence in depth | The repositories validate first; the CHECK and FOREIGN KEY constraints are a second line (both are tested)                                                                                           |

## Not yet designed

Refunds (link to the original expense), pending status, recurring templates, savings goals, server schema.
