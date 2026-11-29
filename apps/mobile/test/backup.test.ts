import { describe, expect, it } from 'vitest';
import { DataError } from '../src/data/errors';
import { checksumOf } from '../src/data/services/backup';
import { buildTransactionsCsv, toCsvCell } from '../src/data/services/csv';
import { createOnboardedContext, createTestContext, FOOD, SALARY } from './helpers/testDatabase';

async function populated() {
  const context = await createOnboardedContext({
    today: '2024-03-15',
    openingBalanceMinor: 100_000,
    monthlyBudgetMinor: 500_000,
  });
  const { data, accountId, categoryId } = context;
  const bank = await data.accounts.create({
    name: 'مصرف',
    kind: 'bank',
    currency: 'LYD',
    openingBalanceMinor: 0,
  });
  await data.transactions.create({
    kind: 'expense',
    amountMinor: 12_345,
    accountId,
    categoryId: categoryId(FOOD),
    occurredOn: '2024-03-10',
    note: 'غداء, مع "أصدقاء"',
  });
  await data.transactions.create({
    kind: 'income',
    amountMinor: 900_000,
    accountId,
    categoryId: categoryId(SALARY),
    occurredOn: '2024-03-01',
  });
  await data.transactions.create({
    kind: 'transfer',
    amountMinor: 50_000,
    accountId,
    transferAccountId: bank.id,
    occurredOn: '2024-03-12',
  });
  const deleted = await data.transactions.create({
    kind: 'expense',
    amountMinor: 777,
    accountId,
    categoryId: categoryId(FOOD),
    occurredOn: '2024-03-11',
  });
  await data.transactions.remove(deleted.id);
  await data.settings.setMany({ theme: 'dark', digits: 'arab' });
  return context;
}

describe('backup and restore', () => {
  it('round-trips everything, including settings and tombstones', async () => {
    const source = await populated();
    const exported = await source.data.backup.exportBackup();
    const text = JSON.stringify(exported);

    const target = await createTestContext('2024-03-15');
    const summary = await target.data.backup.restoreBackup(text);
    expect(summary).toMatchObject({ accounts: 2, transactions: 4 });

    const reExported = await target.data.backup.exportBackup();
    expect(reExported.data).toEqual(exported.data);
    expect(await target.data.settings.getAll()).toMatchObject({
      onboarded: true,
      theme: 'dark',
      digits: 'arab',
    });
    expect((await target.data.dashboard.getDashboard()).expenseMinor).toBe(12_345);
    expect(
      (await target.data.accounts.listWithBalances()).map((account) => account.balanceMinor),
    ).toEqual([937_655, 50_000]);
  });

  it('replaces existing data on restore', async () => {
    const source = await populated();
    const text = JSON.stringify(await source.data.backup.exportBackup());
    const target = await createOnboardedContext({ openingBalanceMinor: 5 });
    await target.data.backup.restoreBackup(text);
    expect(await target.data.transactions.countActive()).toBe(3);
    expect((await target.data.accounts.list()).map((account) => account.name)).toEqual([
      'نقدي',
      'مصرف',
    ]);
  });

  it('detects a damaged file through the checksum', async () => {
    const source = await populated();
    const text = JSON.stringify(await source.data.backup.exportBackup());
    const tampered = text.replace('"amount_minor":12345', '"amount_minor":99999');
    expect(tampered).not.toBe(text);
    const target = await createTestContext();
    await expect(target.data.backup.restoreBackup(tampered)).rejects.toThrow(/checksum/);
  });

  it.each([
    ['not JSON', 'hello'],
    ['empty text', ''],
    ['a JSON array', '[]'],
    ['the wrong format tag', JSON.stringify({ format: 'other', version: 1 })],
    [
      'missing data',
      JSON.stringify({
        format: 'mizan-backup',
        version: 1,
        schemaVersion: 1,
        exportedAt: 1,
        checksum: 'x',
      }),
    ],
  ])('rejects %s', async (_label, text) => {
    const target = await createOnboardedContext();
    await expect(target.data.backup.restoreBackup(text)).rejects.toMatchObject({
      code: 'BACKUP_INVALID',
    });
    expect(await target.data.accounts.list()).toHaveLength(1);
  });

  it('rejects a backup from a newer schema', async () => {
    const source = await populated();
    const exported = await source.data.backup.exportBackup();
    const newer = { ...exported, schemaVersion: 99 };
    const target = await createTestContext();
    await expect(target.data.backup.restoreBackup(JSON.stringify(newer))).rejects.toThrow(/newer/);
  });

  it('rolls back completely when the database rejects the contents', async () => {
    const source = await populated();
    const exported = await source.data.backup.exportBackup();
    const corruptedData = {
      ...exported.data,
      transactions: [
        ...exported.data.transactions,
        { ...exported.data.transactions[0]!, id: 'forged', account_id: 'no-such-account' },
      ],
    };
    const forged = { ...exported, data: corruptedData, checksum: checksumOf(corruptedData) };

    const target = await createOnboardedContext({ openingBalanceMinor: 42 });
    await expect(target.data.backup.restoreBackup(JSON.stringify(forged))).rejects.toBeInstanceOf(
      DataError,
    );
    expect((await target.data.accounts.list()).map((account) => account.name)).toEqual(['نقدي']);
    expect((await target.data.accounts.listWithBalances())[0]?.balanceMinor).toBe(42);
    expect((await target.data.settings.getAll()).onboarded).toBe(true);
  });

  it('rejects rows that break database constraints', async () => {
    const source = await populated();
    const exported = await source.data.backup.exportBackup();
    const badAmount = {
      ...exported.data,
      transactions: exported.data.transactions.map((row) => ({ ...row, amount_minor: -1 })),
    };
    const forged = { ...exported, data: badAmount, checksum: checksumOf(badAmount) };
    const target = await createTestContext();
    await expect(target.data.backup.restoreBackup(JSON.stringify(forged))).rejects.toMatchObject({
      code: 'BACKUP_INVALID',
    });
  });

  it('resets all data and returns to the pre-onboarding state', async () => {
    const context = await populated();
    await context.data.backup.resetAllData();
    expect(await context.data.transactions.countActive()).toBe(0);
    expect(await context.data.accounts.list()).toHaveLength(0);
    expect(await context.data.categories.list()).toHaveLength(0);
    expect((await context.data.settings.getAll()).onboarded).toBe(false);
    await context.data.onboarding.complete({
      currency: 'USD',
      accountName: 'جديد',
      openingBalanceMinor: 0,
      monthlyBudgetMinor: null,
      budgetStartDay: 1,
    });
    expect((await context.data.settings.getAll()).mainCurrency).toBe('USD');
  });
});

describe('CSV export', () => {
  it('writes a BOM, header, CRLF rows and exact decimals', async () => {
    const context = await populated();
    const items = await context.data.transactions.list({ sort: 'oldest' });
    const csv = buildTransactionsCsv(items);
    expect(
      csv.startsWith('\uFEFFdate,type,category,account,transfer_to,amount,currency,note\r\n'),
    ).toBe(true);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('2024-03-01,income,الراتب,نقدي,,900.000,LYD,');
    expect(lines[2]).toBe(`2024-03-10,expense,${FOOD},نقدي,,12.345,LYD,"غداء, مع ""أصدقاء"""`);
    expect(lines[3]).toBe('2024-03-12,transfer,,نقدي,مصرف,50.000,LYD,');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(toCsvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(toCsvCell('+1')).toBe("'+1");
    expect(toCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(toCsvCell('-5')).toBe("'-5");
    expect(toCsvCell('plain')).toBe('plain');
    expect(toCsvCell('two\nlines')).toBe('"two\nlines"');
  });
});
