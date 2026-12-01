import type { Database } from './database';

export interface Migration {
  version: number;
  statements: string[];
}

// The baseline migration is deliberately idempotent (IF NOT EXISTS) so a database
// whose schema was created but whose migration record was lost — for example when
// the app was killed mid-migration — can recover instead of failing on every launch.
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0),
        kind TEXT NOT NULL CHECK (kind IN ('cash', 'bank', 'wallet')),
        currency TEXT NOT NULL,
        opening_balance_minor INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'local_only'
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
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
      )`,
      `CREATE TABLE IF NOT EXISTS transactions (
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
      )`,
      `CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY,
        category_id TEXT REFERENCES categories (id),
        amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0 AND amount_minor <= 10000000000000),
        effective_from TEXT NOT NULL CHECK (effective_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'local_only'
      )`,
      `CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions (occurred_on) WHERE deleted_at IS NULL`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions (account_id, occurred_on) WHERE deleted_at IS NULL`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_transfer_account ON transactions (transfer_account_id) WHERE deleted_at IS NULL AND transfer_account_id IS NOT NULL`,
      `CREATE INDEX IF NOT EXISTS idx_transactions_category_date ON transactions (category_id, occurred_on) WHERE deleted_at IS NULL`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_scope_start ON budgets (COALESCE(category_id, ''), effective_from) WHERE deleted_at IS NULL`,
    ],
  },
];

export async function runMigrations(
  database: Database,
  migrations: Migration[] = MIGRATIONS,
  now: () => number = Date.now,
): Promise<number[]> {
  await database.run(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)',
  );
  const appliedRows = await database.all<{ version: number }>(
    'SELECT version FROM schema_migrations',
  );
  const appliedVersions = new Set(appliedRows.map((row) => row.version));
  const newlyApplied: number[] = [];

  for (const migration of [...migrations].sort((first, second) => first.version - second.version)) {
    if (appliedVersions.has(migration.version)) continue;
    await database.transaction(async (executor) => {
      for (const statement of migration.statements) await executor.run(statement);
      await executor.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
        migration.version,
        now(),
      ]);
    });
    newlyApplied.push(migration.version);
  }
  return newlyApplied;
}
