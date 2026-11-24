import { DEFAULT_CATEGORIES } from "@mizan/shared";
import type { Database, Queryable } from "./driver";

export const DEFAULT_ACCOUNT_ID = "acc_default";
export const DEFAULT_ACCOUNT_NAME = "نقدًا";

export interface SeedOptions {
  /** ISO instant used for created_at/updated_at. Defaults to now. */
  now?: string;
  currency?: string;
  accountName?: string;
}

/**
 * First-launch seed: settings row, one cash account and the default
 * categories. Idempotent — a database that already has settings is left
 * untouched, so user deletions/edits are never resurrected.
 */
export async function seedIfNeeded(db: Database, options: SeedOptions = {}): Promise<boolean> {
  const existing = await db.get<{ count: number }>("SELECT COUNT(*) AS count FROM settings");
  if ((existing?.count ?? 0) > 0) return false;

  const now = options.now ?? new Date().toISOString();
  const currency = options.currency ?? "LYD";

  await db.transaction(async (tx: Queryable) => {
    await tx.run(
      `INSERT INTO settings (id, display_name, currency, theme, month_start_day, numeral_style,
         week_starts_on, onboarding_completed, created_at, updated_at)
       VALUES (1, NULL, ?, 'system', 1, 'latn', 0, 0, ?, ?)`,
      [currency, now, now],
    );

    await tx.run(
      `INSERT INTO accounts (id, name, type, currency, opening_balance_minor, is_default, is_archived,
         sort_order, created_at, updated_at)
       VALUES (?, ?, 'cash', ?, 0, 1, 0, 0, ?, ?)`,
      [DEFAULT_ACCOUNT_ID, options.accountName ?? DEFAULT_ACCOUNT_NAME, currency, now, now],
    );

    for (const category of DEFAULT_CATEGORIES) {
      await tx.run(
        `INSERT INTO categories (id, kind, name_ar, icon, color, is_system, sort_order, is_archived,
           created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, 0, ?, ?)`,
        [
          category.id,
          category.kind,
          category.nameAr,
          category.icon,
          category.color,
          category.sortOrder,
          now,
          now,
        ],
      );
    }
  });

  return true;
}
