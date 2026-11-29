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

describe('dashboard on calendar months', () => {
  it('counts only the current period, with exact boundaries', async () => {
    const context = await createOnboardedContext({
      today: '2024-03-15',
      openingBalanceMinor: 500_000,
      monthlyBudgetMinor: 1_000_000,
    });
    const add = adder(context);
    await add('expense', 200_000, '2024-03-01', FOOD);
    await add('expense', 100_000, '2024-03-15', TRANSPORT);
    await add('expense', 50_000, '2024-02-29', FOOD);
    await add('expense', 30_000, '2024-04-01', SHOPPING);
    await add('income', 800_000, '2024-03-10', SALARY);

    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.period).toEqual({ start: '2024-03-01', endExclusive: '2024-04-01' });
    expect(dashboard.expenseMinor).toBe(300_000);
    expect(dashboard.incomeMinor).toBe(800_000);
    expect(dashboard.balanceMinor).toBe(920_000);
    expect(dashboard.elapsedDays).toBe(15);
    expect(dashboard.daysLeft).toBe(17);
  });

  it('computes budget progress, remaining and a safe daily allowance', async () => {
    const context = await createOnboardedContext({
      today: '2024-03-15',
      monthlyBudgetMinor: 1_000_000,
    });
    await adder(context)('expense', 300_000, '2024-03-10', FOOD);
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.budget).toMatchObject({
      spentMinor: 300_000,
      remainingMinor: 700_000,
      status: 'ok',
      usedBasisPoints: 3000,
    });
    expect(dashboard.dailyAllowanceMinor).toBe(41_176);
  });

  it('warns at 80% and flags over-budget with a zero allowance', async () => {
    const context = await createOnboardedContext({
      today: '2024-03-15',
      monthlyBudgetMinor: 1_000_000,
    });
    const add = adder(context);
    await add('expense', 800_000, '2024-03-02', FOOD);
    expect((await context.data.dashboard.getDashboard()).budget?.status).toBe('warning');
    await add('expense', 250_000, '2024-03-03', FOOD);
    const over = await context.data.dashboard.getDashboard();
    expect(over.budget).toMatchObject({ status: 'over', remainingMinor: -50_000 });
    expect(over.dailyAllowanceMinor).toBe(0);
  });

  it('has no budget fields when none is set', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.budget).toBeNull();
    expect(dashboard.dailyAllowanceMinor).toBeNull();
  });

  it('breaks spending down by category with shares', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const add = adder(context);
    await add('expense', 200_000, '2024-03-02', FOOD);
    await add('expense', 100_000, '2024-03-03', TRANSPORT);
    const { categories } = await context.data.dashboard.getDashboard();
    expect(
      categories.map((share) => [share.name, share.totalMinor, share.shareBasisPoints]),
    ).toEqual([
      [FOOD, 200_000, 6667],
      [TRANSPORT, 100_000, 3333],
    ]);
  });

  it('zero-fills the daily series up to today', async () => {
    const context = await createOnboardedContext({ today: '2024-03-04' });
    await adder(context)('expense', 5_000, '2024-03-02', FOOD);
    const { daily } = await context.data.dashboard.getDashboard();
    expect(daily).toEqual([
      { date: '2024-03-01', totalMinor: 0 },
      { date: '2024-03-02', totalMinor: 5_000 },
      { date: '2024-03-03', totalMinor: 0 },
      { date: '2024-03-04', totalMinor: 0 },
    ]);
  });

  it('shows the six most recent transactions, newest first', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const add = adder(context);
    for (let day = 1; day <= 8; day++) await add('expense', 1_000 * day, `2024-03-0${day}`, FOOD);
    const { recent } = await context.data.dashboard.getDashboard();
    expect(recent).toHaveLength(6);
    expect(recent[0]?.occurredOn).toBe('2024-03-08');
  });

  it('ignores deleted transactions everywhere', async () => {
    const context = await createOnboardedContext({
      today: '2024-03-15',
      monthlyBudgetMinor: 100_000,
    });
    const created = await adder(context)('expense', 90_000, '2024-03-02', FOOD);
    await context.data.transactions.remove(created.id);
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.expenseMinor).toBe(0);
    expect(dashboard.categories).toHaveLength(0);
    expect(dashboard.budget?.status).toBe('ok');
  });

  it('works on a brand new database with no transactions', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const dashboard = await context.data.dashboard.getDashboard();
    expect([dashboard.expenseMinor, dashboard.incomeMinor, dashboard.balanceMinor]).toEqual([
      0, 0, 0,
    ]);
    expect(dashboard.changeBasisPoints).toBeNull();
  });
});

describe('comparison with the previous period', () => {
  it('compares to the same number of elapsed days, including a leap February', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const add = adder(context);
    await add('expense', 120_000, '2024-02-10', FOOD);
    await add('expense', 999_000, '2024-02-29', FOOD);
    await add('expense', 300_000, '2024-03-05', FOOD);
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.previousToDateMinor).toBe(120_000);
    expect(dashboard.changeBasisPoints).toBe(15_000);
  });

  it('does not count future-dated spending as month-to-date', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const add = adder(context);
    await add('expense', 100_000, '2024-02-10', FOOD);
    await add('expense', 100_000, '2024-03-05', FOOD);
    await add('expense', 900_000, '2024-03-28', FOOD);
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.expenseMinor).toBe(1_000_000);
    expect(dashboard.changeBasisPoints).toBe(0);
  });

  it('reports a decrease as a negative change', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15' });
    const add = adder(context);
    await add('expense', 200_000, '2024-02-05', FOOD);
    await add('expense', 50_000, '2024-03-05', FOOD);
    expect((await context.data.dashboard.getDashboard()).changeBasisPoints).toBe(-7500);
  });
});

describe('dashboard with a salary-day budget cycle', () => {
  it('uses periods that start on the 25th', async () => {
    const context = await createOnboardedContext({ today: '2024-03-15', startDay: 25 });
    const add = adder(context);
    await add('expense', 1_000, '2024-02-24', FOOD);
    await add('expense', 2_000, '2024-02-25', FOOD);
    await add('expense', 4_000, '2024-03-24', FOOD);
    await add('expense', 8_000, '2024-03-25', FOOD);
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.period).toEqual({ start: '2024-02-25', endExclusive: '2024-03-25' });
    expect(dashboard.expenseMinor).toBe(6_000);
  });

  it('rolls into the next period on the start day', async () => {
    const context = await createOnboardedContext({ today: '2024-03-25', startDay: 25 });
    await adder(context)('expense', 8_000, '2024-03-25', FOOD);
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.period.start).toBe('2024-03-25');
    expect(dashboard.expenseMinor).toBe(8_000);
    expect(dashboard.elapsedDays).toBe(1);
  });

  it('clamps start day 31 in a leap February', async () => {
    const context = await createOnboardedContext({ today: '2024-02-29', startDay: 31 });
    const dashboard = await context.data.dashboard.getDashboard();
    expect(dashboard.period).toEqual({ start: '2024-02-29', endExclusive: '2024-03-31' });
  });
});
