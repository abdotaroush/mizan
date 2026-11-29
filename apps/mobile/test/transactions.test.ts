import { describe, expect, it } from 'vitest';
import { DataError } from '../src/data/errors';
import { createOnboardedContext, FOOD, SALARY, TRANSPORT } from './helpers/testDatabase';

async function setup() {
  const context = await createOnboardedContext({ openingBalanceMinor: 100_000 });
  const bank = await context.data.accounts.create({
    name: 'مصرف',
    kind: 'bank',
    currency: 'LYD',
    openingBalanceMinor: 0,
  });
  return { ...context, bankId: bank.id };
}

describe('creating transactions', () => {
  it('creates expense, income and transfer rows', async () => {
    const { data, accountId, bankId, categoryId } = await setup();
    const expense = await data.transactions.create({
      kind: 'expense',
      amountMinor: 12_500,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
      note: '  غداء  ',
    });
    expect(expense.note).toBe('غداء');
    await data.transactions.create({
      kind: 'income',
      amountMinor: 500_000,
      accountId,
      categoryId: categoryId(SALARY),
      occurredOn: '2024-03-01',
    });
    const transfer = await data.transactions.create({
      kind: 'transfer',
      amountMinor: 50_000,
      accountId,
      transferAccountId: bankId,
      occurredOn: '2024-03-11',
    });
    expect(transfer.categoryId).toBeNull();
    expect(await data.transactions.countActive()).toBe(3);
  });

  it('treats an empty note as no note', async () => {
    const { data, accountId, categoryId } = await setup();
    const created = await data.transactions.create({
      kind: 'expense',
      amountMinor: 1,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
      note: '   ',
    });
    expect(created.note).toBeNull();
  });

  it.each([
    ['zero amount', { amountMinor: 0 }],
    ['negative amount', { amountMinor: -1 }],
    ['fractional amount', { amountMinor: 1.5 }],
    ['amount above the limit', { amountMinor: 10_000_000_000_001 }],
    ['impossible date', { occurredOn: '2023-02-29' }],
    ['malformed date', { occurredOn: '10/03/2024' }],
    ['unknown kind', { kind: 'refund' }],
    ['overlong note', { note: 'x'.repeat(501) }],
    ['missing category', { categoryId: null }],
    ['transfer destination on an expense', { transferAccountId: 'whatever' }],
  ])('rejects %s', async (_label, overrides) => {
    const { data, accountId, categoryId } = await setup();
    const input = {
      kind: 'expense',
      amountMinor: 1000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
      ...overrides,
    };
    await expect(data.transactions.create(input as never)).rejects.toThrow();
    expect(await data.transactions.countActive()).toBe(0);
  });

  it('accepts a leap day and rejects the same date in a common year', async () => {
    const { data, accountId, categoryId } = await setup();
    const base = {
      kind: 'expense' as const,
      amountMinor: 1000,
      accountId,
      categoryId: categoryId(FOOD),
    };
    await expect(
      data.transactions.create({ ...base, occurredOn: '2024-02-29' }),
    ).resolves.toBeDefined();
    await expect(data.transactions.create({ ...base, occurredOn: '2023-02-29' })).rejects.toThrow();
  });

  it('rejects a category of the wrong type and unknown references', async () => {
    const { data, accountId, categoryId } = await setup();
    const base = { amountMinor: 1000, accountId, occurredOn: '2024-03-10' };
    await expect(
      data.transactions.create({ ...base, kind: 'expense', categoryId: categoryId(SALARY) }),
    ).rejects.toThrow(DataError);
    await expect(
      data.transactions.create({ ...base, kind: 'income', categoryId: categoryId(FOOD) }),
    ).rejects.toThrow(DataError);
    await expect(
      data.transactions.create({ ...base, kind: 'expense', categoryId: 'nope' }),
    ).rejects.toThrow(DataError);
    await expect(
      data.transactions.create({
        ...base,
        kind: 'expense',
        accountId: 'nope',
        categoryId: categoryId(FOOD),
      }),
    ).rejects.toThrow(DataError);
  });

  it('validates transfers', async () => {
    const { data, accountId, bankId, categoryId } = await setup();
    const usd = await data.accounts.create({
      name: 'دولار',
      kind: 'cash',
      currency: 'USD',
      openingBalanceMinor: 0,
    });
    const base = {
      kind: 'transfer' as const,
      amountMinor: 1000,
      accountId,
      occurredOn: '2024-03-10',
    };
    await expect(data.transactions.create({ ...base })).rejects.toThrow(/destination/);
    await expect(
      data.transactions.create({ ...base, transferAccountId: accountId }),
    ).rejects.toThrow(/different/);
    await expect(data.transactions.create({ ...base, transferAccountId: usd.id })).rejects.toThrow(
      /currency/,
    );
    await expect(
      data.transactions.create({
        ...base,
        transferAccountId: bankId,
        categoryId: categoryId(FOOD),
      }),
    ).rejects.toThrow(/category/);
    await expect(data.transactions.create({ ...base, transferAccountId: 'ghost' })).rejects.toThrow(
      DataError,
    );
  });
});

describe('editing and deleting', () => {
  it('updates fields and bumps updated_at', async () => {
    const { data, accountId, categoryId } = await setup();
    const created = await data.transactions.create({
      kind: 'expense',
      amountMinor: 1000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
    });
    const updated = await data.transactions.update(created.id, {
      kind: 'expense',
      amountMinor: 2000,
      accountId,
      categoryId: categoryId(TRANSPORT),
      occurredOn: '2024-03-12',
      note: 'تاكسي',
    });
    expect(updated.updatedAt).toBeGreaterThan(created.updatedAt);
    const stored = await data.transactions.getById(created.id);
    expect(stored).toMatchObject({
      amountMinor: 2000,
      occurredOn: '2024-03-12',
      note: 'تاكسي',
      categoryName: TRANSPORT,
    });
  });

  it('can change a transaction from expense to income', async () => {
    const { data, accountId, categoryId } = await setup();
    const created = await data.transactions.create({
      kind: 'expense',
      amountMinor: 1000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
    });
    await data.transactions.update(created.id, {
      kind: 'income',
      amountMinor: 1000,
      accountId,
      categoryId: categoryId(SALARY),
      occurredOn: '2024-03-10',
    });
    expect((await data.transactions.getById(created.id))?.kind).toBe('income');
  });

  it('soft-deletes: hidden from reads, row kept as a tombstone', async () => {
    const { data, database, accountId, categoryId } = await setup();
    const created = await data.transactions.create({
      kind: 'expense',
      amountMinor: 1000,
      accountId,
      categoryId: categoryId(FOOD),
      occurredOn: '2024-03-10',
    });
    await data.transactions.remove(created.id);
    expect(await data.transactions.getById(created.id)).toBeNull();
    expect(await data.transactions.list()).toHaveLength(0);
    const raw = await database.first<{ deleted_at: number }>(
      'SELECT deleted_at FROM transactions WHERE id = ?',
      [created.id],
    );
    expect(raw?.deleted_at).not.toBeNull();
    await expect(data.transactions.remove(created.id)).rejects.toThrow(DataError);
    await expect(
      data.transactions.update(created.id, {
        kind: 'expense',
        amountMinor: 1,
        accountId,
        categoryId: categoryId(FOOD),
        occurredOn: '2024-03-10',
      }),
    ).rejects.toThrow(DataError);
  });

  it('keeps showing a deleted custom category on old transactions and still allows editing them', async () => {
    const { data, accountId } = await setup();
    const custom = await data.categories.create('expense', {
      name: 'قهوة',
      icon: '☕',
      color: '#112233',
    });
    const created = await data.transactions.create({
      kind: 'expense',
      amountMinor: 1000,
      accountId,
      categoryId: custom.id,
      occurredOn: '2024-03-10',
    });
    await data.categories.remove(custom.id);
    expect((await data.transactions.getById(created.id))?.categoryName).toBe('قهوة');
    await expect(
      data.transactions.update(created.id, {
        kind: 'expense',
        amountMinor: 1000,
        accountId,
        categoryId: custom.id,
        occurredOn: '2024-03-10',
        note: 'تعديل',
      }),
    ).resolves.toBeDefined();
    await expect(
      data.transactions.create({
        kind: 'expense',
        amountMinor: 1000,
        accountId,
        categoryId: custom.id,
        occurredOn: '2024-03-10',
      }),
    ).rejects.toThrow(DataError);
  });
});

describe('listing, search, filters and sorting', () => {
  async function seeded() {
    const context = await setup();
    const { data, accountId, bankId, categoryId } = context;
    const add = (
      kind: 'expense' | 'income',
      amountMinor: number,
      occurredOn: string,
      category: string,
      note?: string,
      account = accountId,
    ) =>
      data.transactions.create({
        kind,
        amountMinor,
        accountId: account,
        categoryId: categoryId(category),
        occurredOn,
        note,
      });
    await add('expense', 5000, '2024-03-01', FOOD, 'عشاء مع الأصدقاء');
    await add('expense', 20_000, '2024-03-05', TRANSPORT, 'بنزين');
    await add('expense', 1500, '2024-03-05', FOOD, 'خصم 100% على القهوة');
    await add('income', 900_000, '2024-03-02', SALARY, 'راتب مارس', bankId);
    return context;
  }

  it('sorts newest first by default and supports every sort order', async () => {
    const { data } = await seeded();
    expect((await data.transactions.list()).map((item) => item.occurredOn)).toEqual([
      '2024-03-05',
      '2024-03-05',
      '2024-03-02',
      '2024-03-01',
    ]);
    expect((await data.transactions.list({ sort: 'oldest' }))[0]?.occurredOn).toBe('2024-03-01');
    expect((await data.transactions.list({ sort: 'highest' }))[0]?.amountMinor).toBe(900_000);
    expect((await data.transactions.list({ sort: 'lowest' }))[0]?.amountMinor).toBe(1500);
  });

  it('filters by kind, category, account, currency and date range', async () => {
    const { data, bankId, categoryId } = await seeded();
    expect(await data.transactions.list({ kind: 'income' })).toHaveLength(1);
    expect(await data.transactions.list({ categoryId: categoryId(FOOD) })).toHaveLength(2);
    expect(await data.transactions.list({ accountId: bankId })).toHaveLength(1);
    expect(await data.transactions.list({ currency: 'USD' })).toHaveLength(0);
    const range = await data.transactions.list({
      fromDate: '2024-03-02',
      toDateExclusive: '2024-03-05',
    });
    expect(range.map((item) => item.occurredOn)).toEqual(['2024-03-02']);
  });

  it('searches notes and category names', async () => {
    const { data } = await seeded();
    expect(await data.transactions.list({ search: 'بنزين' })).toHaveLength(1);
    expect(await data.transactions.list({ search: FOOD })).toHaveLength(2);
    expect(await data.transactions.list({ search: '   ' })).toHaveLength(4);
  });

  it('treats % and _ in the search text literally', async () => {
    const { data } = await seeded();
    expect(await data.transactions.list({ search: '100%' })).toHaveLength(1);
    expect(await data.transactions.list({ search: '%' })).toHaveLength(1);
    expect(await data.transactions.list({ search: '_' })).toHaveLength(0);
  });

  it('paginates and clamps limits', async () => {
    const { data } = await seeded();
    expect(await data.transactions.list({ limit: 2 })).toHaveLength(2);
    expect(await data.transactions.list({ limit: 2, offset: 3 })).toHaveLength(1);
    expect(await data.transactions.list({ limit: 0 })).toHaveLength(1);
    expect(await data.transactions.list({ limit: 999_999 })).toHaveLength(4);
  });

  it('is not vulnerable to SQL injection through search text', async () => {
    const { data } = await seeded();
    expect(await data.transactions.list({ search: "'; DROP TABLE transactions; --" })).toHaveLength(
      0,
    );
    expect(await data.transactions.list()).toHaveLength(4);
  });
});
