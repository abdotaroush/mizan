import { describe, expect, it } from 'vitest';
import { createOnboardedContext, FOOD, SALARY, SHOPPING, TRANSPORT } from './helpers/testDatabase';

type Context = Awaited<ReturnType<typeof createOnboardedContext>>;

function adder(context: Context) {
  return (kind: 'expense' | 'income', amountMinor: number, occurredOn: string, category: string) =>
    context.data.transactions.create({
      kind,
      amountMinor,
      accountId: context.accountId,
      categoryId: context.categoryId(category),
      occurredOn,
    });
}

describe('period report', () => {
  it('totals, net, average per elapsed day and top categories', async () => {
    const context = await createOnboardedContext({ today: '2024-03-20' });
    const add = adder(context);
    await add('expense', 10_000, '2024-03-09', FOOD);
    await add('expense', 20_000, '2024-03-10', TRANSPORT);
    await add('expense', 5_000, '2024-03-15', SHOPPING);
    await add('expense', 7_000, '2024-03-16', FOOD);
    await add('income', 100_000, '2024-03-01', SALARY);

    const report = await context.data.reports.getPeriodReport();
    expect(report).toMatchObject({
      expenseMinor: 42_000,
      incomeMinor: 100_000,
      netMinor: 58_000,
      countedDays: 20,
      averageDailyExpenseMinor: 2_100,
      isCurrentPeriod: true,
    });
    expect(report.topCategories.map((share) => share.name)).toEqual([TRANSPORT, FOOD, SHOPPING]);
    expect(report.incomeByCategory[0]).toMatchObject({ name: SALARY, shareBasisPoints: 10_000 });
  });

  it('groups weekly totals into Saturday-based weeks', async () => {
    const context = await createOnboardedContext({ today: '2024-03-20' });
    const add = adder(context);
    await add('expense', 10_000, '2024-03-09', FOOD);
    await add('expense', 20_000, '2024-03-10', FOOD);
    await add('expense', 5_000, '2024-03-15', FOOD);
    await add('expense', 7_000, '2024-03-16', FOOD);
    const { weekly } = await context.data.reports.getPeriodReport();
    const byWeek = Object.fromEntries(weekly.map((week) => [week.weekStart, week.totalMinor]));
    expect(byWeek['2024-03-09']).toBe(35_000);
    expect(byWeek['2024-03-16']).toBe(7_000);
    expect(byWeek['2024-02-24']).toBe(0);
  });

  it('reports a past period using its full length', async () => {
    const context = await createOnboardedContext({ today: '2024-03-20' });
    await adder(context)('expense', 29_000, '2024-02-10', FOOD);
    const report = await context.data.reports.getPeriodReport('2024-02-15');
    expect(report.isCurrentPeriod).toBe(false);
    expect(report.countedDays).toBe(29);
    expect(report.averageDailyExpenseMinor).toBe(1_000);
    expect(report.period).toEqual({ start: '2024-02-01', endExclusive: '2024-03-01' });
  });

  it('includes per-category budget performance', async () => {
    const context = await createOnboardedContext({
      today: '2024-03-20',
      monthlyBudgetMinor: 100_000,
    });
    await context.data.budgetOverview.setCategory(context.categoryId(FOOD), 10_000);
    await adder(context)('expense', 12_000, '2024-03-05', FOOD);
    const report = await context.data.reports.getPeriodReport();
    expect(report.categoryBudgets[0]).toMatchObject({ name: FOOD });
    expect(report.categoryBudgets[0]?.progress.status).toBe('over');
    expect(report.overallBudget?.status).toBe('ok');
  });

  it('is empty and safe with no data', async () => {
    const context = await createOnboardedContext({ today: '2024-03-20' });
    const report = await context.data.reports.getPeriodReport();
    expect(report).toMatchObject({
      expenseMinor: 0,
      averageDailyExpenseMinor: 0,
      topCategories: [],
    });
  });
});

describe('trend', () => {
  it('returns the last N periods oldest first', async () => {
    const context = await createOnboardedContext({ today: '2024-03-20' });
    const add = adder(context);
    await add('expense', 3_000, '2024-01-10', FOOD);
    await add('income', 9_000, '2024-02-10', SALARY);
    await add('expense', 5_000, '2024-03-10', FOOD);
    const trend = await context.data.reports.getTrend(3);
    expect(trend.map((point) => point.period.start)).toEqual([
      '2024-01-01',
      '2024-02-01',
      '2024-03-01',
    ]);
    expect(trend.map((point) => point.expenseMinor)).toEqual([3_000, 0, 5_000]);
    expect(trend.map((point) => point.incomeMinor)).toEqual([0, 9_000, 0]);
  });

  it('crosses year boundaries', async () => {
    const context = await createOnboardedContext({ today: '2024-02-10' });
    const trend = await context.data.reports.getTrend(3);
    expect(trend.map((point) => point.period.start)).toEqual([
      '2023-12-01',
      '2024-01-01',
      '2024-02-01',
    ]);
  });
});

describe('budgets over time', () => {
  it('applies a budget from its effective date and carries it forward', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    await context.data.budgetOverview.setOverall(100_000);
    context.setToday('2024-04-10');
    await context.data.budgetOverview.setOverall(200_000);
    const budgets = context.data.budgets;
    expect(await budgets.valueAt(null, '2024-03-01')).toBe(100_000);
    expect(await budgets.valueAt(null, '2024-04-01')).toBe(200_000);
    expect(await budgets.valueAt(null, '2024-05-01')).toBe(200_000);
    expect(await budgets.valueAt(null, '2024-02-01')).toBeNull();
  });

  it('updates in place within the same period and can be cleared with zero', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    await context.data.budgetOverview.setOverall(100_000);
    await context.data.budgetOverview.setOverall(150_000);
    expect(await context.data.budgets.valueAt(null, '2024-03-01')).toBe(150_000);
    const rows = await context.database.all('SELECT id FROM budgets WHERE deleted_at IS NULL');
    expect(rows).toHaveLength(1);

    context.setToday('2024-04-02');
    await context.data.budgetOverview.setOverall(0);
    expect(await context.data.budgets.valueAt(null, '2024-04-01')).toBeNull();
    expect(await context.data.budgets.valueAt(null, '2024-03-01')).toBe(150_000);
  });

  it('removes a category budget when its category is deleted', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const custom = await context.data.categories.create('expense', {
      name: 'قهوة',
      icon: '☕',
      color: '#112233',
    });
    await context.data.budgetOverview.setCategory(custom.id, 20_000);
    expect(await context.data.budgets.categoryValuesAt('2024-03-01')).toHaveLength(1);
    await context.data.categories.remove(custom.id);
    expect(await context.data.budgets.categoryValuesAt('2024-03-01')).toHaveLength(0);
  });

  it('rejects invalid budgets', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    await expect(context.data.budgetOverview.setOverall(-1)).rejects.toThrow();
    await expect(context.data.budgetOverview.setOverall(1.5)).rejects.toThrow();
    await expect(
      context.data.budgetOverview.setCategory(context.categoryId(SALARY), 1000),
    ).rejects.toThrow(/expense/);
    await expect(context.data.budgetOverview.setCategory('ghost', 1000)).rejects.toThrow();
  });

  it('builds an overview with history, statuses and unbudgeted spending', async () => {
    const context = await createOnboardedContext({
      today: '2024-03-15',
      monthlyBudgetMinor: 100_000,
    });
    const add = adder(context);
    await context.data.budgetOverview.setCategory(context.categoryId(FOOD), 50_000);
    await add('expense', 20_000, '2024-03-05', FOOD);
    await add('expense', 30_000, '2024-03-06', TRANSPORT);
    await context.data.budgets.set(null, 10_000, '2024-02-01');
    await add('expense', 15_000, '2024-02-10', FOOD);

    const overview = await context.data.budgetOverview.getOverview();
    expect(overview.overall).toMatchObject({ spentMinor: 50_000, status: 'ok' });
    expect(overview.categories).toHaveLength(1);
    expect(overview.spendingWithoutBudget.map((share) => share.name)).toEqual([TRANSPORT]);
    expect(overview.history).toHaveLength(6);
    expect(overview.history[0]?.period.start).toBe('2024-02-01');
    expect(overview.history[0]).toMatchObject({
      budgetMinor: 10_000,
      spentMinor: 15_000,
      status: 'over',
    });
    expect(overview.history[1]?.budgetMinor).toBeNull();
  });
});
