import type { Database } from "./driver";
import { getSettings } from "./repositories/settings";
import { seedIfNeeded } from "./seed";

/**
 * Full local reset: removes every user row, keeps the schema, and re-seeds the
 * default categories/account so the app is usable immediately. Runs in one
 * transaction — a failure leaves the previous data untouched.
 */
export async function resetAllData(
  db: Database,
  options: { keepSettings?: boolean; now?: string } = {},
): Promise<void> {
  const now = options.now ?? new Date().toISOString();
  const settings = await getSettings(db);

  await db.transaction(async (tx) => {
    // Order matters: children before parents (foreign keys are enforced).
    await tx.exec("DELETE FROM transactions");
    await tx.exec("DELETE FROM budgets");
    await tx.exec("DELETE FROM recurring_rules");
    await tx.exec("DELETE FROM goals");
    await tx.exec("DELETE FROM categories");
    await tx.exec("DELETE FROM accounts");
    await tx.exec("DELETE FROM settings");
  });

  await seedIfNeeded(db, { now, currency: settings.currency });
  await db.run("UPDATE settings SET theme = ?, month_start_day = ?, numeral_style = ? WHERE id = 1", [
    settings.theme,
    options.keepSettings ? settings.monthStartDay : 1,
    settings.numeralStyle,
  ]);
}
