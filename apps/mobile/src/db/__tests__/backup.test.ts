import { ACC, createTestDb } from "./helpers";
import { createTransaction } from "../repositories/transactions";
import { exportBackup, exportTransactionsCsv, restoreBackup } from "../backup";
import { listTransactions } from "../repositories/transactions";
import { getSettings, updateSettings } from "../repositories/settings";
import { listBudgets, upsertBudget } from "../repositories/budgets";
import { resetAllData } from "../maintenance";
import { listCategories } from "../repositories/categories";

async function seedSomeData() {
  const { db } = await createTestDb();
  await createTransaction(db, {
    type: "expense",
    amountMinor: 1_250,
    currency: "LYD",
    accountId: ACC,
    categoryId: "cat_food",
    occurredOn: "2026-01-10",
    note: 'قهوة, "qahwa"',
  });
  await createTransaction(db, {
    type: "income",
    amountMinor: 100_000,
    currency: "LYD",
    accountId: ACC,
    categoryId: "cat_salary",
    occurredOn: "2026-01-01",
  });
  await upsertBudget(db, { scope: "total", limitMinor: 200_000, currency: "LYD" });
  return db;
}

describe("CSV export", () => {
  it("writes a BOM, a header row and exact decimal amounts", async () => {
    const db = await seedSomeData();
    const csv = await exportTransactionsCsv(db);
    expect(csv.startsWith("\uFEFF")).toBe(true);

    const lines = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(lines[0]).toBe("التاريخ,النوع,المبلغ,العملة,التصنيف,الوسيلة,ملاحظة");
    expect(lines).toHaveLength(3);
    // Newest first: the coffee expense on 2026-01-10.
    expect(lines[1]).toContain("2026-01-10,مصروف,1.250,LYD");
    expect(lines[1]).toContain('"قهوة, ""qahwa"""');
  });

  it("respects a date range", async () => {
    const db = await seedSomeData();
    const csv = await exportTransactionsCsv(db, { from: "2026-01-05", to: "2026-01-31" });
    const lines = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(lines).toHaveLength(2);
  });

  it("scales each row with its own currency, not the active setting", async () => {
    const db = await seedSomeData();
    // Switching the app currency must not re-scale rows recorded in LYD
    // (exponent 3) as if they were USD (exponent 2).
    await updateSettings(db, { currency: "USD" });
    const csv = await exportTransactionsCsv(db);
    expect(csv).toContain("2026-01-10,مصروف,1.250,LYD");
  });
});

describe("backup & restore", () => {
  it("round-trips every table", async () => {
    const db = await seedSomeData();
    await updateSettings(db, { displayName: "عبده", monthStartDay: 25 });

    const backup = await exportBackup(db);
    expect(backup.format).toBe("mizan.backup");
    expect(backup.data.transactions).toHaveLength(2);
    expect(backup.data.budgets).toHaveLength(1);
    expect(backup.data.recurringRules).toEqual([]);
    expect(backup.data.goals).toEqual([]);

    const serialized = JSON.stringify(backup);

    // Wipe everything, then restore.
    await resetAllData(db);
    expect(await listTransactions(db)).toHaveLength(0);
    expect(await listBudgets(db)).toHaveLength(0);
    expect((await getSettings(db)).displayName).toBeNull();

    await restoreBackup(db, JSON.parse(serialized));

    expect(await listTransactions(db)).toHaveLength(2);
    expect(await listBudgets(db)).toHaveLength(1);
    const settings = await getSettings(db);
    expect(settings.displayName).toBe("عبده");
    expect(settings.monthStartDay).toBe(25);
    expect(await listCategories(db)).toHaveLength(15);
  });

  it("rejects a malformed file without touching existing data", async () => {
    const db = await seedSomeData();
    await expect(restoreBackup(db, { format: "nope" })).rejects.toThrow(/غير صالح/);
    await expect(restoreBackup(db, null)).rejects.toThrow(/غير صالح/);
    expect(await listTransactions(db)).toHaveLength(2);
  });

  it("rejects a backup from a newer version", async () => {
    const db = await seedSomeData();
    const backup = await exportBackup(db);
    await expect(restoreBackup(db, { ...backup, version: 99 })).rejects.toThrow(/أحدث/);
  });

  it("rolls back completely when a row violates a constraint", async () => {
    const db = await seedSomeData();
    const backup = await exportBackup(db);
    const broken = {
      ...backup,
      data: {
        ...backup.data,
        transactions: [
          { ...backup.data.transactions[0], amount_minor: -1 },
          ...backup.data.transactions.slice(1),
        ],
      },
    };
    await expect(restoreBackup(db, broken)).rejects.toThrow();
    // Previous data is intact.
    expect(await listTransactions(db)).toHaveLength(2);
  });

  it("restores older backups that predate recurring rules and goals", async () => {
    const db = await seedSomeData();
    const backup = await exportBackup(db);
    const legacy = {
      ...backup,
      data: {
        settings: backup.data.settings,
        accounts: backup.data.accounts,
        categories: backup.data.categories,
        transactions: backup.data.transactions,
        budgets: backup.data.budgets,
      },
    };

    await resetAllData(db);
    await restoreBackup(db, legacy);
    expect(await listTransactions(db)).toHaveLength(2);
    expect(await listBudgets(db)).toHaveLength(1);
  });

  it("refuses a backup without settings before deleting anything", async () => {
    const db = await seedSomeData();
    const backup = await exportBackup(db);
    const noSettings = { ...backup, data: { ...backup.data, settings: [] } };

    await expect(restoreBackup(db, noSettings)).rejects.toThrow(/إعدادات/);
    // The failed restore must not have wiped the database.
    expect(await listTransactions(db)).toHaveLength(2);
    expect((await getSettings(db)).currency).toBe("LYD");
  });
});

describe("reset", () => {
  it("clears user data and re-seeds defaults", async () => {
    const db = await seedSomeData();
    await resetAllData(db);
    expect(await listTransactions(db)).toHaveLength(0);
    expect(await listBudgets(db)).toHaveLength(0);
    expect(await listCategories(db)).toHaveLength(15);
    expect((await getSettings(db)).currency).toBe("LYD");
  });
});
