import { describe, expect, it } from 'vitest';
import { runMigrations } from '../src/data/migrations';
import {
  createNodeDatabase,
  createOnboardedContext,
  createTestContext,
  FOOD,
} from './helpers/testDatabase';

describe('migrations', () => {
  it('applies pending migrations once and is idempotent', async () => {
    const database = createNodeDatabase();
    expect(await runMigrations(database)).toEqual([1]);
    expect(await runMigrations(database)).toEqual([]);
    const tables = await database.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    const names = tables.map((table) => table.name);
    for (const expected of [
      'accounts',
      'budgets',
      'categories',
      'settings',
      'transactions',
      'schema_migrations',
    ]) {
      expect(names).toContain(expected);
    }
  });

  it('recovers when the baseline schema exists but its migration record is missing', async () => {
    const database = createNodeDatabase();
    await runMigrations(database);
    await database.run('DELETE FROM schema_migrations WHERE version = 1');

    expect(await runMigrations(database)).toEqual([1]);
    expect(await database.all('SELECT version FROM schema_migrations')).toEqual([{ version: 1 }]);
  });

  it('rolls a failing migration back completely', async () => {
    const database = createNodeDatabase();
    const broken = [
      { version: 1, statements: ['CREATE TABLE half_done (id TEXT)', 'THIS IS NOT SQL'] },
    ];
    await expect(runMigrations(database, broken)).rejects.toThrow();
    const leftovers = await database.all("SELECT name FROM sqlite_master WHERE name = 'half_done'");
    expect(leftovers).toHaveLength(0);
    const applied = await database.all('SELECT version FROM schema_migrations');
    expect(applied).toHaveLength(0);
  });

  it('runs only newer migrations on an existing database', async () => {
    const context = await createTestContext();
    const next = [
      { version: 1, statements: ['CREATE TABLE ignored (id TEXT)'] },
      { version: 2, statements: ['CREATE TABLE added_later (id TEXT)'] },
    ];
    expect(await runMigrations(context.database, next)).toEqual([2]);
  });
});

describe('database-level integrity (defence in depth, below the repositories)', () => {
  async function insertRaw(
    context: Awaited<ReturnType<typeof createOnboardedContext>>,
    overrides: Record<string, string | number | null>,
  ) {
    const row = {
      id: 'raw-1',
      kind: 'expense',
      amount_minor: 1000,
      account_id: context.accountId,
      transfer_account_id: null,
      category_id: context.categoryId(FOOD),
      occurred_on: '2024-03-10',
      note: null,
      created_at: 1,
      updated_at: 1,
      ...overrides,
    };
    const columns = Object.keys(row);
    await context.database.run(
      `INSERT INTO transactions (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      Object.values(row),
    );
  }

  it('accepts a valid row', async () => {
    const context = await createOnboardedContext();
    await expect(insertRaw(context, {})).resolves.toBeUndefined();
  });

  it.each([
    ['zero amount', { amount_minor: 0 }],
    ['negative amount', { amount_minor: -5 }],
    ['amount above the limit', { amount_minor: 10_000_000_000_001 }],
    ['malformed date', { occurred_on: '2024-3-1' }],
    ['unknown account', { account_id: 'missing' }],
    ['unknown category', { category_id: 'missing' }],
    ['expense without category', { category_id: null }],
    ['unknown kind', { kind: 'refund' }],
    [
      'transfer to the same account',
      { kind: 'transfer', category_id: null, transfer_account_id: 'SELF' },
    ],
  ])('rejects %s', async (_label, overrides) => {
    const context = await createOnboardedContext();
    const resolved = Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [
        key,
        value === 'SELF' ? context.accountId : value,
      ]),
    );
    await expect(insertRaw(context, resolved)).rejects.toThrow();
  });
});
