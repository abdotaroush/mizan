import { z } from 'zod';
import type { DataDependencies, Database, SqlExecutor } from '../database';
import { DataError } from '../errors';
import { MIGRATIONS } from '../migrations';

const integer = z.number().int();
const nullableInteger = integer.nullable();

const accountRow = z.object({
  id: z.string().min(1),
  name: z.string(),
  kind: z.enum(['cash', 'bank', 'wallet']),
  currency: z.string().min(3).max(3),
  opening_balance_minor: integer,
  created_at: integer,
  updated_at: integer,
  deleted_at: nullableInteger,
  sync_state: z.string(),
});

const categoryRow = z.object({
  id: z.string().min(1),
  name: z.string(),
  kind: z.enum(['expense', 'income']),
  icon: z.string(),
  color: z.string(),
  is_default: z.union([z.literal(0), z.literal(1)]),
  sort_order: integer,
  created_at: integer,
  updated_at: integer,
  deleted_at: nullableInteger,
  sync_state: z.string(),
});

const budgetRow = z.object({
  id: z.string().min(1),
  category_id: z.string().nullable(),
  amount_minor: integer,
  effective_from: z.string(),
  created_at: integer,
  updated_at: integer,
  deleted_at: nullableInteger,
  sync_state: z.string(),
});

const transactionRow = z.object({
  id: z.string().min(1),
  kind: z.enum(['income', 'expense', 'transfer']),
  amount_minor: integer,
  account_id: z.string(),
  transfer_account_id: z.string().nullable(),
  category_id: z.string().nullable(),
  occurred_on: z.string(),
  note: z.string().nullable(),
  created_at: integer,
  updated_at: integer,
  deleted_at: nullableInteger,
  sync_state: z.string(),
});

const settingRow = z.object({ key: z.string(), value: z.string() });

const backupData = z.object({
  settings: z.array(settingRow),
  accounts: z.array(accountRow),
  categories: z.array(categoryRow),
  budgets: z.array(budgetRow),
  transactions: z.array(transactionRow),
});

const backupFile = z.object({
  format: z.literal('mizan-backup'),
  version: z.literal(1),
  schemaVersion: integer,
  exportedAt: integer,
  checksum: z.string(),
  data: backupData,
});

export type BackupFile = z.infer<typeof backupFile>;
type BackupData = z.infer<typeof backupData>;

export interface RestoreSummary {
  accounts: number;
  categories: number;
  budgets: number;
  transactions: number;
}

const LATEST_SCHEMA_VERSION = Math.max(...MIGRATIONS.map((migration) => migration.version));

const TABLE_COLUMNS = {
  accounts: Object.keys(accountRow.shape),
  categories: Object.keys(categoryRow.shape),
  budgets: Object.keys(budgetRow.shape),
  transactions: Object.keys(transactionRow.shape),
  settings: Object.keys(settingRow.shape),
};

export function createBackupService(database: Database, dependencies: DataDependencies) {
  return { exportBackup, restoreBackup, resetAllData };

  async function exportBackup(): Promise<BackupFile> {
    const data: BackupData = {
      settings: await readRows(database, 'settings', 'key'),
      accounts: await readRows(database, 'accounts', 'created_at, id'),
      categories: await readRows(database, 'categories', 'kind, sort_order, id'),
      budgets: await readRows(database, 'budgets', 'effective_from, id'),
      transactions: await readRows(database, 'transactions', 'occurred_on, created_at, id'),
    };
    return {
      format: 'mizan-backup',
      version: 1,
      schemaVersion: LATEST_SCHEMA_VERSION,
      exportedAt: dependencies.now(),
      checksum: checksumOf(data),
      data,
    };
  }

  async function restoreBackup(fileText: string): Promise<RestoreSummary> {
    const backup = parseBackup(fileText);
    try {
      await database.transaction(async (executor) => {
        await deleteAllRows(executor);
        await insertRows(executor, 'accounts', backup.data.accounts);
        await insertRows(executor, 'categories', backup.data.categories);
        await insertRows(executor, 'budgets', backup.data.budgets);
        await insertRows(executor, 'transactions', backup.data.transactions);
        await insertRows(executor, 'settings', backup.data.settings);
      });
    } catch (error) {
      if (error instanceof DataError) throw error;
      throw new DataError('BACKUP_INVALID', 'The database rejected the backup contents');
    }
    return {
      accounts: backup.data.accounts.length,
      categories: backup.data.categories.length,
      budgets: backup.data.budgets.length,
      transactions: backup.data.transactions.length,
    };
  }

  async function resetAllData(): Promise<void> {
    await database.transaction(async (executor) => {
      await deleteAllRows(executor);
    });
  }
}

export function parseBackup(fileText: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fileText);
  } catch {
    throw new DataError('BACKUP_INVALID', 'The file is not valid JSON');
  }
  const result = backupFile.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new DataError(
      'BACKUP_INVALID',
      `Not a Mizan backup (${firstIssue?.path.join('.') || 'root'}: ${firstIssue?.message ?? 'invalid'})`,
    );
  }
  const backup = result.data;
  if (backup.schemaVersion > LATEST_SCHEMA_VERSION) {
    throw new DataError('BACKUP_INVALID', 'The backup comes from a newer version of the app');
  }
  if (checksumOf(backup.data) !== backup.checksum) {
    throw new DataError('BACKUP_INVALID', 'The backup is damaged (checksum mismatch)');
  }
  return backup;
}

export function checksumOf(data: BackupData): string {
  const text = JSON.stringify(data);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

async function readRows<Row>(
  executor: SqlExecutor,
  table: keyof typeof TABLE_COLUMNS,
  orderBy: string,
) {
  const columns = TABLE_COLUMNS[table].join(', ');
  return (await executor.all<Row>(`SELECT ${columns} FROM ${table} ORDER BY ${orderBy}`)) as never;
}

async function insertRows(
  executor: SqlExecutor,
  table: keyof typeof TABLE_COLUMNS,
  rows: Record<string, string | number | null>[],
) {
  const columns = TABLE_COLUMNS[table];
  const placeholders = columns.map(() => '?').join(', ');
  for (const row of rows) {
    await executor.run(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
      columns.map((column) => row[column] ?? null),
    );
  }
}

async function deleteAllRows(executor: SqlExecutor) {
  for (const table of ['transactions', 'budgets', 'categories', 'accounts', 'settings']) {
    await executor.run(`DELETE FROM ${table}`);
  }
}
