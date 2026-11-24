import { z } from "zod";
import { getCurrencyOrDefault, toMajorString } from "@mizan/shared";
import type { Database, Queryable, SqlValue } from "./driver";
import type { TransactionListItem } from "./types";
import { listTransactions } from "./repositories/transactions";
import { getSettings } from "./repositories/settings";

export const BACKUP_FORMAT = "mizan.backup";
export const BACKUP_VERSION = 1;

const rawRow = z.record(z.string(), z.unknown());

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().positive(),
  createdAt: z.string().optional(),
  appVersion: z.string().optional(),
  data: z.object({
    settings: z.array(rawRow),
    accounts: z.array(rawRow),
    categories: z.array(rawRow),
    transactions: z.array(rawRow),
    budgets: z.array(rawRow),
  }),
});

export type BackupFile = z.infer<typeof backupSchema>;

const TABLE_COLUMNS: Record<keyof BackupFile["data"], readonly string[]> = {
  settings: [
    "id", "display_name", "currency", "theme", "month_start_day", "numeral_style",
    "week_starts_on", "onboarding_completed", "created_at", "updated_at",
  ],
  accounts: [
    "id", "name", "type", "currency", "opening_balance_minor", "color", "icon", "is_default",
    "is_archived", "sort_order", "created_at", "updated_at", "deleted_at", "sync_status", "version",
  ],
  categories: [
    "id", "kind", "name_ar", "icon", "color", "is_system", "sort_order", "is_archived",
    "created_at", "updated_at", "deleted_at", "sync_status", "version",
  ],
  transactions: [
    "id", "type", "amount_minor", "currency", "account_id", "to_account_id", "category_id",
    "refund_of_id", "occurred_on", "occurred_at", "note", "is_pending", "created_at",
    "updated_at", "deleted_at", "sync_status", "version",
  ],
  budgets: [
    "id", "scope", "category_id", "limit_minor", "currency", "period_key", "created_at",
    "updated_at", "deleted_at", "sync_status", "version",
  ],
};

async function dumpTable(db: Queryable, table: keyof BackupFile["data"]): Promise<Record<string, unknown>[]> {
  const columns = TABLE_COLUMNS[table];
  return db.all<Record<string, unknown>>(`SELECT ${columns.join(", ")} FROM ${table}`);
}

export async function exportBackup(db: Queryable, appVersion = "0.1.0"): Promise<BackupFile> {
  const [settings, accounts, categories, transactions, budgets] = await Promise.all([
    dumpTable(db, "settings"),
    dumpTable(db, "accounts"),
    dumpTable(db, "categories"),
    dumpTable(db, "transactions"),
    dumpTable(db, "budgets"),
  ]);

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    appVersion,
    data: { settings, accounts, categories, transactions, budgets },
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

  await db.transaction(async (tx) => {
    await tx.exec("PRAGMA defer_foreign_keys = ON");
    await tx.exec("DELETE FROM transactions");
    await tx.exec("DELETE FROM budgets");
    await tx.exec("DELETE FROM recurring_rules");
    await tx.exec("DELETE FROM goals");
    await tx.exec("DELETE FROM categories");
    await tx.exec("DELETE FROM accounts");
    await tx.exec("DELETE FROM settings");

    const order: (keyof BackupFile["data"])[] = [
      "settings",
      "accounts",
      "categories",
      "transactions",
      "budgets",
    ];

    for (const table of order) {
      const columns = TABLE_COLUMNS[table];
      const rows = data[table];
      for (const row of rows) {
        const placeholders = columns.map(() => "?").join(", ");
        const params = columns.map((column) => coerce(row[column]));
        await tx.run(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`, params);
      }
    }
  });

  const settings = await db.get<{ count: number }>("SELECT COUNT(*) AS count FROM settings");
  if ((settings?.count ?? 0) === 0) {
    throw new Error("النسخة الاحتياطية لا تحتوي على إعدادات");
  }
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
  const currency = getCurrencyOrDefault(settings.currency);
  const rows = await listTransactions(db, {
    from: options.from,
    to: options.to,
    limit: 1000,
    offset: 0,
    order: "date_desc",
  });

  const lines: string[] = [CSV_HEADERS.join(",")];
  for (const row of rows) {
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
