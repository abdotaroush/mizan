import { sumMinor } from '@mizan/shared';
import { describe, expect, it } from 'vitest';
import { createOnboardedContext, FOOD, SALARY } from './helpers/testDatabase';

async function balancesOf(data: Awaited<ReturnType<typeof createOnboardedContext>>['data']) {
  return Object.fromEntries(
    (await data.accounts.listWithBalances()).map((account) => [account.name, account.balanceMinor]),
  );
}

describe('derived balances', () => {
  it('opening balance + income - expenses', async () => {
    const { data, accountId, categoryId } = await createOnboardedContext({
      openingBalanceMinor: 100_000,
    });
    await data.transactions.create({
      kind: 'income',
      amountMinor: 500_000,
      accountId,
      categoryId: categoryId(SALARY),
      occurredOn: '2024-03-01',
    });
    await data.transactions.create({
      kind: 'expense',
      amountMinor: 12_345,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-02',
    });
    expect(await balancesOf(data)).toEqual({ نقدي: 587_655 });
  });

  it('starts at the opening balance with no transactions, including a negative one', async () => {
    const { data } = await createOnboardedContext({ openingBalanceMinor: -5_000 });
    expect(await balancesOf(data)).toEqual({ نقدي: -5_000 });
  });

  it('transfers move money without changing the total', async () => {
    const { data, accountId, categoryId } = await createOnboardedContext({
      openingBalanceMinor: 300_000,
    });
    const bank = await data.accounts.create({
      name: 'مصرف',
      kind: 'bank',
      currency: 'LYD',
      openingBalanceMinor: 50_000,
    });
    await data.transactions.create({
      kind: 'income',
      amountMinor: 70_000,
      accountId,
      categoryId: categoryId(SALARY),
      occurredOn: '2024-03-01',
    });
    const totalBefore = sumMinor(
      (await data.accounts.listWithBalances()).map((account) => account.balanceMinor),
    );

    await data.transactions.create({
      kind: 'transfer',
      amountMinor: 123_456,
      accountId,
      transferAccountId: bank.id,
      occurredOn: '2024-03-05',
    });

    const after = await balancesOf(data);
    expect(after).toEqual({ نقدي: 246_544, مصرف: 173_456 });
    expect(sumMinor(Object.values(after))).toBe(totalBefore);
  });

  it('transfers are excluded from income and expense totals', async () => {
    const { data, accountId } = await createOnboardedContext({ today: '2024-03-15' });
    const bank = await data.accounts.create({
      name: 'مصرف',
      kind: 'bank',
      currency: 'LYD',
      openingBalanceMinor: 0,
    });
    await data.transactions.create({
      kind: 'transfer',
      amountMinor: 10_000,
      accountId,
      transferAccountId: bank.id,
      occurredOn: '2024-03-05',
    });
    const dashboard = await data.dashboard.getDashboard();
    expect(dashboard.expenseMinor).toBe(0);
    expect(dashboard.incomeMinor).toBe(0);
  });

  it('editing amount, deleting and re-categorising keep balances consistent', async () => {
    const { data, accountId, categoryId } = await createOnboardedContext({
      openingBalanceMinor: 10_000,
    });
    const expense = await data.transactions.create({
      kind: 'expense',
      amountMinor: 4_000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-02',
    });
    expect(await balancesOf(data)).toEqual({ نقدي: 6_000 });

    await data.transactions.update(expense.id, {
      kind: 'expense',
      amountMinor: 9_000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-02',
    });
    expect(await balancesOf(data)).toEqual({ نقدي: 1_000 });

    await data.transactions.update(expense.id, {
      kind: 'income',
      amountMinor: 9_000,
      accountId,
      categoryId: categoryId(SALARY),
      occurredOn: '2024-03-02',
    });
    expect(await balancesOf(data)).toEqual({ نقدي: 19_000 });

    await data.transactions.remove(expense.id);
    expect(await balancesOf(data)).toEqual({ نقدي: 10_000 });
  });

  it('deleting a transfer restores both accounts', async () => {
    const { data, accountId } = await createOnboardedContext({ openingBalanceMinor: 80_000 });
    const bank = await data.accounts.create({
      name: 'مصرف',
      kind: 'bank',
      currency: 'LYD',
      openingBalanceMinor: 0,
    });
    const transfer = await data.transactions.create({
      kind: 'transfer',
      amountMinor: 30_000,
      accountId,
      transferAccountId: bank.id,
      occurredOn: '2024-03-05',
    });
    await data.transactions.remove(transfer.id);
    expect(await balancesOf(data)).toEqual({ نقدي: 80_000, مصرف: 0 });
  });

  it('handles very large amounts without losing precision', async () => {
    const { data, accountId, categoryId } = await createOnboardedContext();
    for (let index = 0; index < 5; index++) {
      await data.transactions.create({
        kind: 'income',
        amountMinor: 10_000_000_000_000,
        accountId,
        categoryId: categoryId(SALARY),
        occurredOn: '2024-03-01',
      });
    }
    await data.transactions.create({
      kind: 'expense',
      amountMinor: 1,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-01',
    });
    expect(await balancesOf(data)).toEqual({ نقدي: 49_999_999_999_999 });
  });

  it('keeps currencies separate', async () => {
    const { data, accountId, categoryId } = await createOnboardedContext({
      today: '2024-03-15',
      openingBalanceMinor: 1_000_000,
    });
    const usd = await data.accounts.create({
      name: 'دولار نقدي',
      kind: 'cash',
      currency: 'USD',
      openingBalanceMinor: 20_000,
    });
    await data.transactions.create({
      kind: 'expense',
      amountMinor: 1_050,
      accountId: usd.id,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-05',
    });
    await data.transactions.create({
      kind: 'expense',
      amountMinor: 5_000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-05',
    });

    const dashboard = await data.dashboard.getDashboard();
    expect(dashboard.currency).toBe('LYD');
    expect(dashboard.expenseMinor).toBe(5_000);
    expect(dashboard.balanceMinor).toBe(995_000);
    expect(await balancesOf(data)).toMatchObject({ 'دولار نقدي': 18_950 });
  });
});
