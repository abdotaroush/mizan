import { z } from "zod";
import { getCurrencyOrDefault, toMajorString } from "@mizan/shared";
import type { Database, Queryable, SqlValue } from "./driver";
import type { TransactionListItem } from "./types";
import { listTransactions } from "./repositories/transactions";
import { getSettings } from "./repositories/settings";

export const BACKUP_FORMAT = "mizan.backup";
export const BACKUP_VERSION = 1;

const rawRow = z.record(z.string(), z.unknown());
const rowsSchema = z.array(rawRow);

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().positive(),
  createdAt: z.string().optional(),
  appVersion: z.string().optional(),
  data: z.object({
    settings: rowsSchema,
    accounts: rowsSchema,
    categories: rowsSchema,
    transactions: rowsSchema,
    budgets: rowsSchema,
    // Optional so backups created before these tables were included still
    // restore. Older backups simply leave them empty.
    recurringRules: rowsSchema.optional(),
    goals: rowsSchema.optional(),
  }),
});

export type BackupFile = z.infer<typeof backupSchema>;

type BackupTable = keyof BackupFile["data"];

/**
 * Backup key -> physical table + columns. Explicit columns keep backups stable
 * when the schema gains columns (new columns can be added via a migration
 * without silently changing the file format).
 */
const TABLES: Record<BackupTable, { table: string; columns: readonly string[] }> = {
  settings: {
    table: "settings",
    columns: [
      "id", "display_name", "currency", "theme", "month_start_day", "numeral_style",
      "week_starts_on", "onboarding_completed", "created_at", "updated_at",
    ],
  },
  accounts: {
    table: "accounts",
    columns: [
      "id", "name", "type", "currency", "opening_balance_minor", "color", "icon", "is_default",
      "is_archived", "sort_order", "created_at", "updated_at", "deleted_at", "sync_status", "version",
    ],
  },
  categories: {
    table: "categories",
    columns: [
      "id", "kind", "name_ar", "icon", "color", "is_system", "sort_order", "is_archived",
      "created_at", "updated_at", "deleted_at", "sync_status", "version",
    ],
  },
  transactions: {
    table: "transactions",
    columns: [
      "id", "type", "amount_minor", "currency", "account_id", "to_account_id", "category_id",
      "refund_of_id", "occurred_on", "occurred_at", "note", "is_pending", "created_at",
      "updated_at", "deleted_at", "sync_status", "version",
    ],
  },
  budgets: {
    table: "budgets",
    columns: [
      "id", "scope", "category_id", "limit_minor", "currency", "period_key", "created_at",
      "updated_at", "deleted_at", "sync_status", "version",
    ],
  },
  recurringRules: {
    table: "recurring_rules",
    columns: [
      "id", "type", "amount_minor", "currency", "account_id", "category_id", "note", "frequency",
      "interval_count", "day_of_month", "start_on", "end_on", "next_due_on", "last_generated_on",
      "is_paused", "created_at", "updated_at", "deleted_at", "sync_status", "version",
    ],
  },
  goals: {
    table: "goals",
    columns: [
      "id", "name", "target_minor", "saved_minor", "currency", "target_on", "is_archived",
      "created_at", "updated_at", "deleted_at", "sync_status", "version",
    ],
  },
};

/** Parents before children, so foreign keys are satisfied during restore. */
const INSERT_ORDER = [
  "settings",
  "accounts",
  "categories",
  "transactions",
  "budgets",
  "recurringRules",
  "goals",
] as const satisfies readonly BackupTable[];

async function dumpTable(db: Queryable, key: BackupTable): Promise<Record<string, unknown>[]> {
  const { table, columns } = TABLES[key];
  return db.all<Record<string, unknown>>(`SELECT ${columns.join(", ")} FROM ${table}`);
}

export async function exportBackup(db: Queryable, appVersion = "0.1.0"): Promise<BackupFile> {
  const [settings, accounts, categories, transactions, budgets, recurringRules, goals] =
    await Promise.all([
      dumpTable(db, "settings"),
      dumpTable(db, "accounts"),
      dumpTable(db, "categories"),
      dumpTable(db, "transactions"),
      dumpTable(db, "budgets"),
      dumpTable(db, "recurringRules"),
      dumpTable(db, "goals"),
    ]);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    appVersion,
    data: { settings, accounts, categories, transactions, budgets, recurringRules, goals },
  };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

function coerce(value: unknown): SqlValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") return value;
  throw new Error("قيمة غير مدعومة في النسخة الاحتياطية");
}

/**
 * Replaces the entire local dataset with a backup. Atomic: any invalid row
 * aborts the whole restore and the existing data stays intact.
 */
export async function restoreBackup(db: Database, payload: unknown): Promise<void> {
  const parsed = backupSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("ملف النسخة الاحتياطية غير صالح");
  }
  if (parsed.data.version > BACKUP_VERSION) {
    throw new Error("النسخة الاحتياطية أُنشئت بإصدار أحدث من التطبيق");
  }
  const { data } = parsed.data;

  // Validate *before* deleting anything. Previously a file without settings
  // wiped the database and only then reported the problem.
  if (!data.settings.some((row) => Number(row.id) === 1)) {
    throw new Error("النسخة الاحتياطية لا تحتوي على إعدادات");
  }

  await db.transaction(async (tx) => {
    await tx.exec("PRAGMA defer_foreign_keys = ON");
    // Children before parents.
    await tx.exec("DELETE FROM goals");
    await tx.exec("DELETE FROM recurring_rules");
    await tx.exec("DELETE FROM transactions");
    await tx.exec("DELETE FROM budgets");
    await tx.exec("DELETE FROM categories");
    await tx.exec("DELETE FROM accounts");
    await tx.exec("DELETE FROM settings");

    for (const key of INSERT_ORDER) {
      const { table, columns } = TABLES[key];
      const rows = data[key] ?? [];
      for (const row of rows) {
        const placeholders = columns.map(() => "?").join(", ");
        const params = columns.map((column) => coerce(row[column]));
        await tx.run(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`, params);
      }
    }
  });
}

const CSV_HEADERS = [
  "التاريخ",
  "النوع",
  "المبلغ",
  "العملة",
  "التصنيف",
  "الوسيلة",
  "ملاحظة",
];

const TYPE_LABELS: Record<string, string> = {
  expense: "مصروف",
  income: "دخل",
  transfer: "تحويل",
  refund: "استرداد",
};

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * CSV export with a UTF-8 BOM so Excel opens Arabic correctly. Amounts are
 * written as exact decimal strings (never floats) so re-importing is lossless.
 */
export async function exportTransactionsCsv(
  db: Queryable,
  options: { from?: string; to?: string } = {},
): Promise<string> {
  const settings = await getSettings(db);
  const rows = await listTransactions(db, {
    from: options.from,
    to: options.to,
    limit: 1000,
    offset: 0,
    order: "date_desc",
  });

  const lines: string[] = [CSV_HEADERS.join(",")];
  for (const row of rows) {
    // Each row is rendered with its *own* currency exponent; using the active
    // settings currency mis-scaled rows recorded before a currency change.
    const currency = getCurrencyOrDefault(row.currency || settings.currency);
    lines.push(
      [
        row.occurredOn,
        TYPE_LABELS[row.type] ?? row.type,
        toMajorString(row.amountMinor, currency.exponent),
        row.currency,
        row.categoryName ?? "",
        row.accountName,
        row.note ?? "",
      ]
        .map((value) => csvCell(String(value)))
        .join(","),
    );
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function toCsvRow(row: TransactionListItem): string {
  return [row.occurredOn, row.type, row.amountMinor].join(",");
}
