import { MAX_TRANSACTION_MINOR } from '@mizan/shared';
import { describe, expect, it } from 'vitest';
import { createOnboardedContext, FOOD, SALARY } from './helpers/testDatabase';

describe('currency change', () => {
  it('re-denominates every stored amount and all accounts', async () => {
    const context = await createOnboardedContext({
      currency: 'LYD',
      openingBalanceMinor: 250_000,
      monthlyBudgetMinor: 900_000,
    });
    const { data, accountId, categoryId } = context;
    await data.transactions.create({
      kind: 'income',
      amountMinor: 500_500,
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

    const summary = await data.currency.change('USD');

    expect(summary).toEqual({
      from: 'LYD',
      to: 'USD',
      transactions: 2,
      accounts: 1,
      budgets: 1,
      rounded: 1,
    });
    expect((await data.settings.getAll()).mainCurrency).toBe('USD');

    const page = await data.transactions.list({ currency: 'USD' });
    expect(page.map((item) => item.amountMinor).sort((a, b) => a - b)).toEqual([1_235, 50_050]);

    const [account] = await data.accounts.listWithBalances();
    expect(account).toMatchObject({ currency: 'USD', openingBalanceMinor: 25_000 });
    expect(account?.balanceMinor).toBe(25_000 + 50_050 - 1_235);

    const budget = await data.budgets.valueAt(null, '2024-03-01');
    expect(budget).toBe(90_000);
  });

  it('increases precision without losing anything', async () => {
    const context = await createOnboardedContext({
      currency: 'USD',
      openingBalanceMinor: 1_999,
      monthlyBudgetMinor: 50_000,
    });
    const summary = await context.data.currency.change('LYD');

    expect(summary.rounded).toBe(0);
    expect((await context.data.accounts.list())[0]?.openingBalanceMinor).toBe(19_990);
    expect(await context.data.budgets.valueAt(null, '2024-03-01')).toBe(500_000);
  });

  it('is a no-op when the currency is unchanged', async () => {
    const context = await createOnboardedContext({ currency: 'LYD' });
    const summary = await context.data.currency.change('LYD');

    expect(summary).toEqual({
      from: 'LYD',
      to: 'LYD',
      transactions: 0,
      accounts: 0,
      budgets: 0,
      rounded: 0,
    });
    expect((await context.data.accounts.list())[0]?.currency).toBe('LYD');
  });

  it('rejects an unknown currency without touching the data', async () => {
    const context = await createOnboardedContext({ currency: 'LYD', openingBalanceMinor: 1_250 });

    await expect(context.data.currency.change('XXX')).rejects.toMatchObject({
      code: 'UNKNOWN_CURRENCY',
    });
    expect((await context.data.settings.getAll()).mainCurrency).toBe('LYD');
    expect((await context.data.accounts.list())[0]?.openingBalanceMinor).toBe(1_250);
  });

  it('rolls everything back when an amount would exceed the maximum', async () => {
    const context = await createOnboardedContext({ currency: 'JPY' });
    const { data, accountId, categoryId } = context;
    await data.transactions.create({
      kind: 'expense',
      amountMinor: MAX_TRANSACTION_MINOR,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-02',
    });

    await expect(data.currency.change('LYD')).rejects.toMatchObject({ code: 'OVERFLOW' });

    expect((await data.settings.getAll()).mainCurrency).toBe('JPY');
    expect((await data.accounts.list())[0]?.currency).toBe('JPY');
    const page = await data.transactions.list({ currency: 'JPY' });
    expect(page[0]?.amountMinor).toBe(MAX_TRANSACTION_MINOR);
  });
});
