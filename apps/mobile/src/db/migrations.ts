/**
 * Schema migrations.
 *
 * Rules:
 *  - Migrations are append-only. Never edit a shipped migration; add a new one.
 *  - Each migration must be safe to run inside a single transaction.
 *  - `PRAGMA user_version` records how far the database has been migrated.
 *  - Lead with money and date constraints: they are the cheapest place to stop
 *    a corrupt record from ever existing.
 */

export interface Migration {
  version: number;
  name: string;
  up: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "initial_schema",
    up: `
CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  display_name TEXT,
  currency TEXT NOT NULL DEFAULT 'LYD',
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light','dark','system')),
  month_start_day INTEGER NOT NULL DEFAULT 1 CHECK (month_start_day BETWEEN 1 AND 31),
  numeral_style TEXT NOT NULL DEFAULT 'latn' CHECK (numeral_style IN ('latn','arab')),
  week_starts_on INTEGER NOT NULL DEFAULT 0 CHECK (week_starts_on BETWEEN 0 AND 6),
  onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 40),
  type TEXT NOT NULL CHECK (type IN ('cash','bank','card','wallet','other')),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  opening_balance_minor INTEGER NOT NULL DEFAULT 0
    CHECK (opening_balance_minor BETWEEN -1000000000000000 AND 1000000000000000),
  color TEXT,
  icon TEXT,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local','pending','synced')),
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('expense','income')),
  name_ar TEXT NOT NULL CHECK (length(trim(name_ar)) BETWEEN 1 AND 30),
  icon TEXT NOT NULL DEFAULT 'ellipsis',
  color TEXT NOT NULL DEFAULT '#7C7C7C' CHECK (color GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local','pending','synced')),
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('expense','income','transfer','refund')),
  amount_minor INTEGER NOT NULL
    CHECK (amount_minor > 0 AND amount_minor <= 1000000000000000),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  to_account_id TEXT REFERENCES accounts(id) ON DELETE RESTRICT,
  category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  refund_of_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
  occurred_on TEXT NOT NULL
    CHECK (length(occurred_on) = 10
      AND occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  occurred_at TEXT NOT NULL,
  note TEXT CHECK (note IS NULL OR length(note) <= 280),
  is_pending INTEGER NOT NULL DEFAULT 0 CHECK (is_pending IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local','pending','synced')),
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (
    (type = 'transfer'
      AND to_account_id IS NOT NULL
      AND to_account_id <> account_id
      AND category_id IS NULL
      AND refund_of_id IS NULL)
    OR
    (type IN ('expense','income','refund')
      AND category_id IS NOT NULL
      AND to_account_id IS NULL)
  ),
  CHECK (refund_of_id IS NULL OR type = 'refund')
);

CREATE INDEX idx_tx_date ON transactions(occurred_on DESC, occurred_at DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_tx_category ON transactions(category_id, occurred_on)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_tx_account ON transactions(account_id, occurred_on)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_tx_type_date ON transactions(type, occurred_on)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX idx_categories_name ON categories(kind, name_ar)
  WHERE deleted_at IS NULL;

CREATE TABLE budgets (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('total','category')),
  category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  limit_minor INTEGER NOT NULL CHECK (limit_minor > 0 AND limit_minor <= 1000000000000000),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  period_key TEXT CHECK (period_key IS NULL OR period_key GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local','pending','synced')),
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (
    (scope = 'total' AND category_id IS NULL)
    OR (scope = 'category' AND category_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX idx_budgets_unique
  ON budgets(scope, IFNULL(category_id, ''), IFNULL(period_key, ''))
  WHERE deleted_at IS NULL;

CREATE TABLE recurring_rules (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('expense','income')),
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 1000000000000000),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  note TEXT CHECK (note IS NULL OR length(note) <= 280),
  frequency TEXT NOT NULL CHECK (frequency IN ('daily','weekly','monthly','yearly')),
  interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count BETWEEN 1 AND 60),
  day_of_month INTEGER CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31),
  start_on TEXT NOT NULL,
  end_on TEXT,
  next_due_on TEXT NOT NULL,
  last_generated_on TEXT,
  is_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_paused IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local','pending','synced')),
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  target_minor INTEGER NOT NULL CHECK (target_minor > 0),
  saved_minor INTEGER NOT NULL DEFAULT 0 CHECK (saved_minor >= 0),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  target_on TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_status TEXT NOT NULL DEFAULT 'local' CHECK (sync_status IN ('local','pending','synced')),
  version INTEGER NOT NULL DEFAULT 1
);
`,
  },
] as const;

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 0;
