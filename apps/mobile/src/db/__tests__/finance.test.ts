import { periodForDate } from "@mizan/shared";
import { ACC, createTestDb } from "./helpers";
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  restoreTransaction,
  updateTransaction,
} from "../repositories/transactions";
import { categoryBreakdown, dailyTotals, periodTotals, totalBalance } from "../repositories/reports";
import { createAccount, listAccounts } from "../repositories/accounts";
import { getBudgetOverview, upsertBudget } from "../repositories/budgets";
import { listCategories } from "../repositories/categories";
import type { Database } from "../driver";
import type { Transaction } from "../types";

const LYD = "LYD";

async function expense(
  db: Database,
  amountMinor: number,
  occurredOn: string,
  categoryId = "cat_food",
  note: string | null = null,
): Promise<Transaction> {
  return createTransaction(db, {
    type: "expense",
    amountMinor,
    currency: LYD,
    accountId: ACC,
    categoryId,
    occurredOn,
    note,
  });
}

async function income(
  db: Database,
  amountMinor: number,
  occurredOn: string,
  categoryId = "cat_salary",
): Promise<Transaction> {
  return createTransaction(db, {
    type: "income",
    amountMinor,
    currency: LYD,
    accountId: ACC,
    categoryId,
    occurredOn,
  });
}

describe("transaction totals", () => {
  it("records an expense and reflects it everywhere", async () => {
    const { db } = await createTestDb();
    await expense(db, 12_500, "2026-01-10");
    const period = periodForDate("2026-01-10");

    const totals = await periodTotals(db, period, LYD);
    expect(totals.expenseMinor).toBe(12_500);
    expect(totals.netExpenseMinor).toBe(12_500);
    expect(totals.incomeMinor).toBe(0);
    expect(totals.transactionCount).toBe(1);

    expect(await totalBalance(db, LYD)).toBe(-12_500);

    const breakdown = await categoryBreakdown(db, period, LYD);
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0]).toMatchObject({ categoryId: "cat_food", totalMinor: 12_500, percent: 100 });
  });

  it("separates income from expenses", async () => {
    const { db } = await createTestDb();
    await expense(db, 12_500, "2026-01-10");
    await income(db, 500_000, "2026-01-05");
    const period = periodForDate("2026-01-10");

    const totals = await periodTotals(db, period, LYD);
    expect(totals.expenseMinor).toBe(12_500);
    expect(totals.incomeMinor).toBe(500_000);
    expect(totals.netExpenseMinor).toBe(12_500);
    expect(await totalBalance(db, LYD)).toBe(487_500);
  });

  it("nets refunds against their category without touching income", async () => {
    const { db } = await createTestDb();
    await expense(db, 5_000, "2026-01-10");
    await createTransaction(db, {
      type: "refund",
      amountMinor: 2_000,
      currency: LYD,
      accountId: ACC,
      categoryId: "cat_food",
      occurredOn: "2026-01-11",
    });

    const period = periodForDate("2026-01-10");
    const totals = await periodTotals(db, period, LYD);
    expect(totals.expenseMinor).toBe(5_000);
    expect(totals.refundMinor).toBe(2_000);
    expect(totals.netExpenseMinor).toBe(3_000);
    expect(totals.incomeMinor).toBe(0);

    const breakdown = await categoryBreakdown(db, period, LYD);
    expect(breakdown[0]?.totalMinor).toBe(3_000);
    expect(await totalBalance(db, LYD)).toBe(-3_000);
  });

  it("keeps transfers out of income and expense, and net worth unchanged", async () => {
    const { db } = await createTestDb();
    await income(db, 100_000, "2026-01-02");
    const bank = await createAccount(db, {
      name: "مصرف",
      type: "bank",
      currency: LYD,
      openingBalanceMinor: 0,
    });

    const before = await totalBalance(db, LYD);
    await createTransaction(db, {
      type: "transfer",
      amountMinor: 40_000,
      currency: LYD,
      accountId: ACC,
      toAccountId: bank.id,
      occurredOn: "2026-01-03",
    });

    expect(await totalBalance(db, LYD)).toBe(before);
    const period = periodForDate("2026-01-03");
    const totals = await periodTotals(db, period, LYD);
    expect(totals.incomeMinor).toBe(100_000);
    expect(totals.expenseMinor).toBe(0);

    const accounts = await listAccounts(db);
    const cash = accounts.find((a) => a.id === ACC);
    const bankAccount = accounts.find((a) => a.id === bank.id);
    expect(cash?.balanceMinor).toBe(60_000);
    expect(bankAccount?.balanceMinor).toBe(40_000);
  });

  it("assigns transactions to the right period with a custom month start", async () => {
    const { db } = await createTestDb();
    await expense(db, 1_000, "2026-01-24");
    await expense(db, 2_000, "2026-01-25");

    const decemberPeriod = periodForDate("2026-01-10", 25);
    const januaryPeriod = periodForDate("2026-01-25", 25);
    expect(decemberPeriod.key).toBe("2025-12");
    expect(decemberPeriod.start).toBe("2025-12-25");
    expect(decemberPeriod.end).toBe("2026-01-24");
    expect(januaryPeriod.key).toBe("2026-01");

    expect((await periodTotals(db, decemberPeriod, LYD)).netExpenseMinor).toBe(1_000);
    expect((await periodTotals(db, januaryPeriod, LYD)).netExpenseMinor).toBe(2_000);
  });

  it("stays exact for large values", async () => {
    const { db } = await createTestDb();
    await expense(db, 999_999_999_999_000, "2026-01-10");
    await expense(db, 1, "2026-01-10");
    const period = periodForDate("2026-01-10");
    expect((await periodTotals(db, period, LYD)).expenseMinor).toBe(999_999_999_999_001);
    expect(await totalBalance(db, LYD)).toBe(-999_999_999_999_001);
  });

  it("fills daily gaps for charts", async () => {
    const { db } = await createTestDb();
    await expense(db, 1_000, "2026-02-03");
    const period = periodForDate("2026-02-10");
    const series = await dailyTotals(db, period, LYD);
    expect(series).toHaveLength(28);
    expect(series[0]).toEqual({ date: "2026-02-01", totalMinor: 0, count: 0 });
    expect(series[2]?.totalMinor).toBe(1_000);
    expect(series.reduce((sum, point) => sum + point.totalMinor, 0)).toBe(1_000);
  });
});

describe("editing and deleting", () => {
  it("updates aggregates after an edit", async () => {
    const { db } = await createTestDb();
    const created = await expense(db, 1_000, "2026-01-10");
    await updateTransaction(db, created.id, { amountMinor: 3_000, categoryId: "cat_transport" });

    const period = periodForDate("2026-01-10");
    expect((await periodTotals(db, period, LYD)).netExpenseMinor).toBe(3_000);
    const breakdown = await categoryBreakdown(db, period, LYD);
    expect(breakdown[0]?.categoryId).toBe("cat_transport");
  });

  it("excludes soft-deleted rows and supports undo", async () => {
    const { db } = await createTestDb();
    const created = await expense(db, 5_000, "2026-01-10");
    await deleteTransaction(db, created.id);

    const period = periodForDate("2026-01-10");
    expect((await periodTotals(db, period, LYD)).transactionCount).toBe(0);
    expect(await totalBalance(db, LYD)).toBe(0);
    expect(await listTransactions(db)).toHaveLength(0);

    await restoreTransaction(db, created.id);
    expect((await periodTotals(db, period, LYD)).netExpenseMinor).toBe(5_000);
  });

  it("refuses to delete a row twice", async () => {
    const { db } = await createTestDb();
    const created = await expense(db, 1_000, "2026-01-10");
    await deleteTransaction(db, created.id);
    await expect(deleteTransaction(db, created.id)).rejects.toThrow(/غير موجودة/);
  });

  it("moves the ordering timestamp when the calendar day changes", async () => {
    const { db } = await createTestDb();
    const created = await expense(db, 1_000, "2026-01-10");
    await updateTransaction(db, created.id, { occurredOn: "2026-01-20" });

    const updated = await getTransaction(db, created.id);
    expect(updated?.occurredOn).toBe("2026-01-20");
    // Otherwise the edited row keeps its old position in the history list.
    expect(updated?.occurredAt?.slice(0, 10)).toBe("2026-01-20");
  });
});

describe("validation at the repository boundary", () => {
  const base = {
    type: "expense" as const,
    amountMinor: 1_000,
    currency: LYD,
    accountId: ACC,
    categoryId: "cat_food",
    occurredOn: "2026-01-10",
  };

  it("rejects zero and over-precise amounts", async () => {
    const { db } = await createTestDb();
    await expect(createTransaction(db, { ...base, amountMinor: 0 })).rejects.toThrow();
    await expect(createTransaction(db, { ...base, amountMinor: -5 })).rejects.toThrow();
    await expect(createTransaction(db, { ...base, amountMinor: 10.5 })).rejects.toThrow();
  });

  it("rejects a category of the wrong kind", async () => {
    const { db } = await createTestDb();
    await expect(createTransaction(db, { ...base, categoryId: "cat_salary" })).rejects.toThrow(
      /تصنيف مصروف/,
    );
  });

  it("rejects an unknown account", async () => {
    const { db } = await createTestDb();
    await expect(createTransaction(db, { ...base, accountId: "nope" })).rejects.toThrow(
      /الحساب غير موجود/,
    );
  });

  it("rejects a refund that does not point at an expense", async () => {
    const { db } = await createTestDb();
    const salary = await income(db, 1_000, "2026-01-02");
    await expect(
      createTransaction(db, { ...base, type: "refund", refundOfId: salary.id }),
    ).rejects.toThrow(/الاسترداد/);
  });

  it("rejects transfers to the same account", async () => {
    const { db } = await createTestDb();
    await expect(
      createTransaction(db, { ...base, type: "transfer", categoryId: null, toAccountId: ACC }),
    ).rejects.toThrow();
  });
});

describe("history filters", () => {
  it("filters by search, type and range", async () => {
    const { db } = await createTestDb();
    await expense(db, 1_000, "2026-01-05", "cat_food", "غداء مع الأصدقاء");
    await expense(db, 2_000, "2026-01-20", "cat_transport", "بنزين");
    await income(db, 50_000, "2026-02-01");

    expect(await listTransactions(db, { search: "غداء" })).toHaveLength(1);
    expect(await listTransactions(db, { search: "%" })).toHaveLength(0);
    expect(await listTransactions(db, { types: ["income"] })).toHaveLength(1);
    expect(await listTransactions(db, { from: "2026-01-01", to: "2026-01-31" })).toHaveLength(2);
    expect(await listTransactions(db, { categoryId: "cat_transport" })).toHaveLength(1);

    const newest = await listTransactions(db, { limit: 1 });
    expect(newest).toHaveLength(1);
    expect(newest[0]?.occurredOn).toBe("2026-02-01");
  });

  it("filters by currency so old-currency rows are hidden", async () => {
    const { db } = await createTestDb();
    await expense(db, 1_000, "2026-01-05");
    const usd = await createAccount(db, {
      name: "USD wallet",
      type: "cash",
      currency: "USD",
      openingBalanceMinor: 0,
    });
    await createTransaction(db, {
      type: "expense",
      amountMinor: 500,
      currency: "USD",
      accountId: usd.id,
      categoryId: "cat_food",
      occurredOn: "2026-01-06",
    });

    expect(await listTransactions(db, { currency: LYD })).toHaveLength(1);
    expect(await listTransactions(db, { currency: "USD" })).toHaveLength(1);
    expect(await listTransactions(db, { currency: "EUR" })).toHaveLength(0);
  });
});

describe("category usage stats", () => {
  it("uses a bounded window and nets refunds against the category kind", async () => {
    const { db } = await createTestDb();
    await expense(db, 5_000, "2026-01-10", "cat_food");
    await createTransaction(db, {
      type: "refund",
      amountMinor: 2_000,
      currency: LYD,
      accountId: ACC,
      categoryId: "cat_food",
      occurredOn: "2026-01-12",
    });
    await expense(db, 9_000, "2026-03-01", "cat_food"); // in the future
    await expense(db, 1_000, "2025-12-01", "cat_food"); // outside the window

    const expenseCats = await listCategories(db, {
      kind: "expense",
      withUsage: true,
      today: "2026-01-20",
    });
    const food = expenseCats.find((c) => c.id === "cat_food");
    // Count excludes the future-dated row (5k + refund + 1k from the past).
    expect(food?.usageCount).toBe(3);
    expect(food?.recentTotalMinor).toBe(3_000);

    const incomeCats = await listCategories(db, {
      kind: "income",
      withUsage: true,
      today: "2026-01-20",
    });
    // Income categories must never absorb expense rows from the window.
    expect(incomeCats.every((c) => c.recentTotalMinor === 0)).toBe(true);
  });
});

describe("budgets", () => {
  it("computes total and category progress", async () => {
    const { db } = await createTestDb();
    const period = periodForDate("2026-01-10");

    await upsertBudget(db, { scope: "total", limitMinor: 100_000, currency: LYD });
    await upsertBudget(db, {
      scope: "category",
      categoryId: "cat_food",
      limitMinor: 20_000,
      currency: LYD,
    });

    await expense(db, 30_000, "2026-01-10", "cat_food");
    await expense(db, 5_000, "2026-01-11", "cat_transport");

    const overview = await getBudgetOverview(db, period, LYD);
    expect(overview.totals.netExpenseMinor).toBe(35_000);
    expect(overview.total?.percent).toBe(35);
    expect(overview.total?.remainingMinor).toBe(65_000);
    expect(overview.total?.isOver).toBe(false);

    const food = overview.categories.find((c) => c.budget.categoryId === "cat_food");
    expect(food?.spentMinor).toBe(30_000);
    expect(food?.isOver).toBe(true);
    expect(food?.percent).toBe(150);
    expect(food?.categoryName).toBe("طعام ومشروبات");
  });

  it("updates an existing budget instead of duplicating it", async () => {
    const { db } = await createTestDb();
    const first = await upsertBudget(db, { scope: "total", limitMinor: 100_000, currency: LYD });
    const second = await upsertBudget(db, { scope: "total", limitMinor: 200_000, currency: LYD });
    expect(second.id).toBe(first.id);
    expect(second.limitMinor).toBe(200_000);

    const all = await db.all("SELECT id FROM budgets WHERE deleted_at IS NULL");
    expect(all).toHaveLength(1);
  });

  it("lets a period-specific budget override the default", async () => {
    const { db } = await createTestDb();
    await upsertBudget(db, { scope: "total", limitMinor: 100_000, currency: LYD });
    await upsertBudget(db, {
      scope: "total",
      limitMinor: 150_000,
      currency: LYD,
      periodKey: "2026-01",
    });

    const january = await getBudgetOverview(db, periodForDate("2026-01-10"), LYD);
    const february = await getBudgetOverview(db, periodForDate("2026-02-10"), LYD);
    expect(january.total?.budget.limitMinor).toBe(150_000);
    expect(february.total?.budget.limitMinor).toBe(100_000);
  });

  it("keeps the default when the override was created first", async () => {
    // Regression: the resolver used to keep whichever row it saw first, so an
    // override created before the default leaked into every later period.
    const { db } = await createTestDb();
    await upsertBudget(db, {
      scope: "total",
      limitMinor: 150_000,
      currency: LYD,
      periodKey: "2026-01",
    });
    await upsertBudget(db, { scope: "total", limitMinor: 100_000, currency: LYD });

    expect((await getBudgetOverview(db, periodForDate("2026-01-10"), LYD)).total?.budget.limitMinor).toBe(150_000);
    expect((await getBudgetOverview(db, periodForDate("2026-02-10"), LYD)).total?.budget.limitMinor).toBe(100_000);
    expect((await getBudgetOverview(db, periodForDate("2025-12-10"), LYD)).total?.budget.limitMinor).toBe(100_000);
  });

  it("keeps a category budget visible before it has spending", async () => {
    const { db } = await createTestDb();
    await upsertBudget(db, {
      scope: "category",
      categoryId: "cat_food",
      limitMinor: 20_000,
      currency: LYD,
    });

    const overview = await getBudgetOverview(db, periodForDate("2026-01-10"), LYD);
    const food = overview.categories.find((c) => c.budget.categoryId === "cat_food");
    expect(food?.categoryName).toBe("طعام ومشروبات");
    expect(food?.categoryColor).toBeTruthy();
    expect(food?.spentMinor).toBe(0);
  });

  it("ignores budgets from another currency", async () => {
    const { db } = await createTestDb();
    await upsertBudget(db, { scope: "total", limitMinor: 1_000, currency: "USD" });
    const overview = await getBudgetOverview(db, periodForDate("2026-01-10"), LYD);
    expect(overview.total).toBeNull();
  });
});
