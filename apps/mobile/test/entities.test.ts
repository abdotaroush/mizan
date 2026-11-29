import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/data/repositories/settings';
import { createOnboardedContext, createTestContext, FOOD } from './helpers/testDatabase';

describe('onboarding', () => {
  it('seeds categories, the first account, settings and the budget atomically', async () => {
    const context = await createTestContext('2024-03-15');
    await context.data.onboarding.complete({
      currency: 'LYD',
      accountName: 'نقدي',
      openingBalanceMinor: 250_000,
      monthlyBudgetMinor: 900_000,
      budgetStartDay: 25,
    });
    const settings = await context.data.settings.getAll();
    expect(settings).toMatchObject({ onboarded: true, mainCurrency: 'LYD', budgetStartDay: 25 });
    expect((await context.data.categories.list('expense')).length).toBe(10);
    expect((await context.data.categories.list('income')).length).toBe(5);
    expect((await context.data.accounts.listWithBalances())[0]?.balanceMinor).toBe(250_000);
    expect(await context.data.budgets.valueAt(null, '2024-02-25')).toBe(900_000);
  });

  it('refuses to run twice', async () => {
    const context = await createOnboardedContext();
    await expect(
      context.data.onboarding.complete({
        currency: 'LYD',
        accountName: 'x',
        openingBalanceMinor: 0,
        monthlyBudgetMinor: null,
        budgetStartDay: 1,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('leaves nothing behind when a later step fails', async () => {
    const context = await createTestContext();
    await expect(
      context.data.onboarding.complete({
        currency: 'LYD',
        accountName: '   ',
        openingBalanceMinor: 0,
        monthlyBudgetMinor: null,
        budgetStartDay: 1,
      }),
    ).rejects.toThrow();
    expect(await context.data.categories.list()).toHaveLength(0);
    expect((await context.data.settings.getAll()).onboarded).toBe(false);
  });

  it.each([
    ['unknown currency', { currency: 'XXX' }],
    ['zero budget', { monthlyBudgetMinor: 0 }],
    ['negative budget', { monthlyBudgetMinor: -5 }],
    ['invalid start day', { budgetStartDay: 32 }],
  ])('rejects %s', async (_label, overrides) => {
    const context = await createTestContext();
    const input = {
      currency: 'LYD',
      accountName: 'نقدي',
      openingBalanceMinor: 0,
      monthlyBudgetMinor: null,
      budgetStartDay: 1,
      ...overrides,
    };
    await expect(context.data.onboarding.complete(input)).rejects.toThrow();
    expect((await context.data.settings.getAll()).onboarded).toBe(false);
    expect(await context.data.accounts.list()).toHaveLength(0);
  });
});

describe('accounts', () => {
  it('validates names, kinds and balances', async () => {
    const { data } = await createOnboardedContext();
    await expect(
      data.accounts.create({ name: '', kind: 'cash', currency: 'LYD', openingBalanceMinor: 0 }),
    ).rejects.toThrow();
    await expect(
      data.accounts.create({
        name: 'x'.repeat(41),
        kind: 'cash',
        currency: 'LYD',
        openingBalanceMinor: 0,
      }),
    ).rejects.toThrow();
    await expect(
      data.accounts.create({
        name: 'a',
        kind: 'crypto' as never,
        currency: 'LYD',
        openingBalanceMinor: 0,
      }),
    ).rejects.toThrow();
    await expect(
      data.accounts.create({ name: 'a', kind: 'cash', currency: 'LYD', openingBalanceMinor: 1.5 }),
    ).rejects.toThrow();
    await expect(
      data.accounts.create({ name: 'a', kind: 'cash', currency: 'ZZZ', openingBalanceMinor: 0 }),
    ).rejects.toThrow();
  });

  it('refuses to delete an account that has transactions or is the last one', async () => {
    const { data, accountId, categoryId } = await createOnboardedContext();
    await expect(data.accounts.remove(accountId)).rejects.toMatchObject({ code: 'CONFLICT' });
    const extra = await data.accounts.create({
      name: 'مصرف',
      kind: 'bank',
      currency: 'LYD',
      openingBalanceMinor: 0,
    });
    const created = await data.transactions.create({
      kind: 'expense',
      amountMinor: 1000,
      accountId: extra.id,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
    });
    await expect(data.accounts.remove(extra.id)).rejects.toMatchObject({ code: 'CONFLICT' });
    await data.transactions.remove(created.id);
    await data.accounts.remove(extra.id);
    expect(await data.accounts.list()).toHaveLength(1);
  });

  it('updates name and opening balance', async () => {
    const { data, accountId } = await createOnboardedContext();
    await data.accounts.update(accountId, {
      name: 'محفظتي',
      kind: 'wallet',
      openingBalanceMinor: 5_000,
    });
    expect((await data.accounts.listWithBalances())[0]).toMatchObject({
      name: 'محفظتي',
      kind: 'wallet',
      balanceMinor: 5_000,
      currency: 'LYD',
    });
  });
});

describe('categories', () => {
  it('creates custom categories with sort order and rejects duplicates case-insensitively', async () => {
    const { data } = await createOnboardedContext();
    const created = await data.categories.create('expense', {
      name: 'Coffee',
      icon: '☕',
      color: '#112233',
    });
    expect(created.sortOrder).toBe(10);
    await expect(
      data.categories.create('expense', { name: ' coffee ', icon: '☕', color: '#112233' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      data.categories.create('income', { name: 'coffee', icon: '☕', color: '#112233' }),
    ).resolves.toBeDefined();
  });

  it('validates icon and colour', async () => {
    const { data } = await createOnboardedContext();
    await expect(
      data.categories.create('expense', { name: 'x', icon: '', color: '#112233' }),
    ).rejects.toThrow();
    await expect(
      data.categories.create('expense', { name: 'x', icon: '☕', color: 'red' }),
    ).rejects.toThrow();
    await expect(
      data.categories.create('transfer' as never, { name: 'x', icon: '☕', color: '#112233' }),
    ).rejects.toThrow();
  });

  it('protects defaults from deletion but allows renaming', async () => {
    const { data, categoryId } = await createOnboardedContext();
    await expect(data.categories.remove(categoryId(FOOD))).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    const renamed = await data.categories.update(categoryId(FOOD), {
      name: 'مأكولات',
      icon: '🍔',
      color: '#FF0000',
    });
    expect(renamed.name).toBe('مأكولات');
  });

  it('allows re-using the name of a deleted category', async () => {
    const { data } = await createOnboardedContext();
    const first = await data.categories.create('expense', {
      name: 'قهوة',
      icon: '☕',
      color: '#112233',
    });
    await data.categories.remove(first.id);
    await expect(
      data.categories.create('expense', { name: 'قهوة', icon: '☕', color: '#112233' }),
    ).resolves.toBeDefined();
  });
});

describe('settings', () => {
  it('returns defaults, persists and validates values', async () => {
    const context = await createTestContext();
    expect(await context.data.settings.getAll()).toEqual(DEFAULT_SETTINGS);
    await context.data.settings.set('theme', 'dark');
    await context.data.settings.set('budgetStartDay', 28);
    expect(await context.data.settings.getAll()).toMatchObject({
      theme: 'dark',
      budgetStartDay: 28,
    });
    await expect(context.data.settings.set('theme', 'neon' as never)).rejects.toThrow();
    await expect(context.data.settings.set('digits', 'roman' as never)).rejects.toThrow();
    await expect(context.data.settings.set('budgetStartDay', 0)).rejects.toThrow();
    await expect(context.data.settings.set('budgetStartDay', 1.5)).rejects.toThrow();
    await expect(context.data.settings.set('mainCurrency', 'XXX')).rejects.toThrow();
  });

  it('falls back to defaults for corrupted stored values', async () => {
    const context = await createTestContext();
    await context.database.run(
      "INSERT INTO settings (key, value) VALUES ('theme', 'banana'), ('budgetStartDay', '99')",
    );
    expect(await context.data.settings.getAll()).toMatchObject({
      theme: 'system',
      budgetStartDay: 1,
    });
  });
});
