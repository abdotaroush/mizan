import type { DataDependencies, SqlExecutor } from '../database';
import { createAccountsRepository } from './accounts';
import { createAggregatesRepository } from './aggregates';
import { createBudgetsRepository } from './budgets';
import { createCategoriesRepository } from './categories';
import { createSettingsRepository } from './settings';
import { createTransactionsRepository } from './transactions';

export function createRepositories(executor: SqlExecutor, dependencies: DataDependencies) {
  return {
    accounts: createAccountsRepository(executor, dependencies),
    categories: createCategoriesRepository(executor, dependencies),
    transactions: createTransactionsRepository(executor, dependencies),
    budgets: createBudgetsRepository(executor, dependencies),
    settings: createSettingsRepository(executor),
    aggregates: createAggregatesRepository(executor),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
