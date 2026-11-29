import { DatabaseSync } from 'node:sqlite';
import type { Database, DataDependencies, SqlExecutor, SqlValue } from '../../src/data/database';
import { createDataLayer } from '../../src/data';
import type { DataLayer } from '../../src/data';
import { runMigrations } from '../../src/data/migrations';

export function createNodeDatabase(): Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');

  const executor: SqlExecutor = {
    async run(sql, params = []) {
      sqlite.prepare(sql).run(...(params as SqlValue[]));
    },
    async all<Row>(sql: string, params: SqlValue[] = []) {
      return sqlite.prepare(sql).all(...params) as Row[];
    },
    async first<Row>(sql: string, params: SqlValue[] = []) {
      return (sqlite.prepare(sql).get(...params) as Row | undefined) ?? null;
    },
  };

  return {
    ...executor,
    async transaction<Result>(work: (executor: SqlExecutor) => Promise<Result>) {
      sqlite.exec('BEGIN');
      try {
        const result = await work(executor);
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export interface TestContext {
  database: Database;
  data: DataLayer;
  dependencies: DataDependencies;
  setToday(date: string): void;
}

export async function createTestContext(initialToday = '2024-03-15'): Promise<TestContext> {
  const database = createNodeDatabase();
  let currentToday = initialToday;
  let idCounter = 0;
  let clock = 1_700_000_000_000;
  const dependencies: DataDependencies = {
    newId: () => `id-${++idCounter}`,
    now: () => clock++,
    today: () => currentToday,
  };
  await runMigrations(database, undefined, dependencies.now);
  return {
    database,
    dependencies,
    data: createDataLayer(database, dependencies),
    setToday(date: string) {
      currentToday = date;
    },
  };
}

export interface OnboardedOptions {
  today?: string;
  currency?: string;
  startDay?: number;
  openingBalanceMinor?: number;
  monthlyBudgetMinor?: number | null;
}

export async function createOnboardedContext(options: OnboardedOptions = {}) {
  const context = await createTestContext(options.today);
  await context.data.onboarding.complete({
    currency: options.currency ?? 'LYD',
    accountName: 'نقدي',
    openingBalanceMinor: options.openingBalanceMinor ?? 0,
    monthlyBudgetMinor: options.monthlyBudgetMinor ?? null,
    budgetStartDay: options.startDay ?? 1,
  });
  const [account] = await context.data.accounts.list();
  const categories = await context.data.categories.list();
  const categoryId = (name: string) => {
    const match = categories.find((category) => category.name === name);
    if (!match) throw new Error(`Missing category ${name}`);
    return match.id;
  };
  return { ...context, accountId: (account as { id: string }).id, categoryId };
}

export const FOOD = 'الطعام والمطاعم';
export const TRANSPORT = 'المواصلات';
export const SHOPPING = 'التسوق';
export const SALARY = 'الراتب';
