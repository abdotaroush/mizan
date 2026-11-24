import { ACC, createTestDb } from "./helpers";
import { getSettings } from "../repositories/settings";
import { listCategories } from "../repositories/categories";
import { listAccounts } from "../repositories/accounts";
import { runMigrations } from "../migrate";
import { seedIfNeeded } from "../seed";

describe("schema & migrations", () => {
  it("creates the schema and records the version", async () => {
    const { db } = await createTestDb({ seed: false });
    const version = await db.get<{ user_version: number }>("PRAGMA user_version");
    expect(version?.user_version).toBe(1);

    const tables = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    const names = tables.map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "accounts",
        "budgets",
        "categories",
        "goals",
        "recurring_rules",
        "settings",
        "transactions",
      ]),
    );
  });

  it("is idempotent", async () => {
    const { db } = await createTestDb({ seed: false });
    const again = await runMigrations(db);
    expect(again.applied).toEqual([]);
    expect(again.to).toBe(1);
  });

  it("enforces foreign keys", async () => {
    const { db } = await createTestDb();
    await expect(
      db.run(
        `INSERT INTO transactions (id, type, amount_minor, currency, account_id, category_id,
           occurred_on, occurred_at, created_at, updated_at)
         VALUES ('t1','expense',100,'LYD','missing','cat_food','2026-01-01','2026-01-01T10:00:00Z',
           '2026-01-01T10:00:00Z','2026-01-01T10:00:00Z')`,
      ),
    ).rejects.toThrow();
  });

  it("rejects invalid monetary values and dates", async () => {
    const { db } = await createTestDb();
    const insert = (amount: number, date = "2026-01-01", type = "expense") =>
      db.run(
        `INSERT INTO transactions (id, type, amount_minor, currency, account_id, category_id,
           occurred_on, occurred_at, created_at, updated_at)
         VALUES (?, ?, ?, 'LYD', ?, 'cat_food', ?, '2026-01-01T10:00:00Z',
           '2026-01-01T10:00:00Z','2026-01-01T10:00:00Z')`,
        [`t_${Math.random()}`, type, amount, ACC, date],
      );

    await expect(insert(0)).rejects.toThrow(/CHECK/i);
    await expect(insert(-100)).rejects.toThrow(/CHECK/i);
    await expect(insert(1_000_000_000_000_001)).rejects.toThrow(/CHECK/i);
    await expect(insert(100, "2026-1-1")).rejects.toThrow(/CHECK/i);
    await expect(insert(100, "01/01/2026")).rejects.toThrow(/CHECK/i);
    await expect(insert(100, "2026-01-01", "bogus")).rejects.toThrow(/CHECK/i);
    await expect(insert(100)).resolves.toBeDefined();
  });

  it("requires a category for expenses and a target for transfers", async () => {
    const { db } = await createTestDb();
    await expect(
      db.run(
        `INSERT INTO transactions (id, type, amount_minor, currency, account_id, occurred_on,
           occurred_at, created_at, updated_at)
         VALUES ('tx_nocat','expense',100,'LYD',?,'2026-01-01','2026-01-01T10:00:00Z',
           '2026-01-01T10:00:00Z','2026-01-01T10:00:00Z')`,
        [ACC],
      ),
    ).rejects.toThrow(/CHECK/i);

    await expect(
      db.run(
        `INSERT INTO transactions (id, type, amount_minor, currency, account_id, to_account_id,
           occurred_on, occurred_at, created_at, updated_at)
         VALUES ('tx_self','transfer',100,'LYD',?,?,'2026-01-01','2026-01-01T10:00:00Z',
           '2026-01-01T10:00:00Z','2026-01-01T10:00:00Z')`,
        [ACC, ACC],
      ),
    ).rejects.toThrow(/CHECK/i);
  });

  it("keeps category names unique per kind only", async () => {
    const { db } = await createTestDb();
    const insert = (id: string, kind: string, name: string) =>
      db.run(
        `INSERT INTO categories (id, kind, name_ar, icon, color, created_at, updated_at)
         VALUES (?, ?, ?, 'coffee', '#123456', '2026-01-01', '2026-01-01')`,
        [id, kind, name],
      );

    await expect(insert("c1", "expense", "قهوة")).resolves.toBeDefined();
    await expect(insert("c2", "expense", "قهوة")).rejects.toThrow(/UNIQUE/i);
    await expect(insert("c3", "income", "قهوة")).resolves.toBeDefined();
  });
});

describe("seed", () => {
  it("creates settings, a cash account and the default categories", async () => {
    const { db } = await createTestDb();
    const settings = await getSettings(db);
    expect(settings.currency).toBe("LYD");
    expect(settings.monthStartDay).toBe(1);
    expect(settings.onboardingCompleted).toBe(false);

    const categories = await listCategories(db, { withUsage: true });
    expect(categories).toHaveLength(15);
    expect(categories.filter((c) => c.kind === "expense")).toHaveLength(10);

    const accounts = await listAccounts(db);
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.id).toBe(ACC);
    expect(accounts[0]?.isDefault).toBe(true);
  });

  it("does not seed twice", async () => {
    const { db } = await createTestDb();
    const seededAgain = await seedIfNeeded(db);
    expect(seededAgain).toBe(false);
    expect(await listCategories(db)).toHaveLength(15);
  });
});
