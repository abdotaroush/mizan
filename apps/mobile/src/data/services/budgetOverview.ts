import { addDays, budgetProgress, getBudgetPeriod } from '@mizan/shared';
import type { Period } from '@mizan/shared';
import type { DataDependencies, Database } from '../database';
import { createRepositories } from '../repositories';
import type { BudgetHistoryEntry, BudgetOverview, CategoryBudgetProgress } from '../types';

const HISTORY_LENGTH = 6;

export function createBudgetOverviewService(database: Database, dependencies: DataDependencies) {
  return { getOverview, setOverall, setCategory };

  async function getOverview(): Promise<BudgetOverview> {
    const repositories = createRepositories(database, dependencies);
    const settings = await repositories.settings.getAll();
    const currency = settings.mainCurrency;
    const period = getBudgetPeriod(dependencies.today(), settings.budgetStartDay);
    const aggregates = repositories.aggregates;

    const [expenseMinor, overallAmount, categoryValues, spendingByCategory] = await Promise.all([
      aggregates.totalByKind('expense', currency, period.start, period.endExclusive),
      repositories.budgets.valueAt(null, period.start),
      repositories.budgets.categoryValuesAt(period.start),
      aggregates.totalByCategory('expense', currency, period.start, period.endExclusive),
    ]);

    const spendingByCategoryId = new Map(
      spendingByCategory.map((share) => [share.categoryId, share.totalMinor]),
    );
    const categories: CategoryBudgetProgress[] = [];
    for (const value of categoryValues) {
      const category = await repositories.categories.getById(value.categoryId);
      if (!category) continue;
      categories.push({
        categoryId: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        progress: budgetProgress(spendingByCategoryId.get(category.id) ?? 0, value.amountMinor),
      });
    }
    categories.sort(
      (first, second) => second.progress.usedBasisPoints - first.progress.usedBasisPoints,
    );

    const budgetedIds = new Set(categories.map((entry) => entry.categoryId));
    const history = await loadHistory(period, settings.budgetStartDay, currency);

    return {
      currency,
      period,
      overall: overallAmount === null ? null : budgetProgress(expenseMinor, overallAmount),
      categories,
      spendingWithoutBudget: spendingByCategory.filter(
        (share) => !budgetedIds.has(share.categoryId),
      ),
      history,
    };
  }

  async function setOverall(amountMinor: number): Promise<void> {
    const repositories = createRepositories(database, dependencies);
    const periodStart = await currentPeriodStart(repositories);
    await repositories.budgets.set(null, amountMinor, periodStart);
  }

  async function setCategory(categoryId: string, amountMinor: number): Promise<void> {
    const repositories = createRepositories(database, dependencies);
    const periodStart = await currentPeriodStart(repositories);
    await repositories.budgets.set(categoryId, amountMinor, periodStart);
  }

  async function currentPeriodStart(
    repositories: ReturnType<typeof createRepositories>,
  ): Promise<string> {
    const settings = await repositories.settings.getAll();
    return getBudgetPeriod(dependencies.today(), settings.budgetStartDay).start;
  }

  async function loadHistory(
    currentPeriod: Period,
    startDay: number,
    currency: string,
  ): Promise<BudgetHistoryEntry[]> {
    const repositories = createRepositories(database, dependencies);
    const entries: BudgetHistoryEntry[] = [];
    let cursor = addDays(currentPeriod.start, -1);

    for (let index = 0; index < HISTORY_LENGTH; index++) {
      const period = getBudgetPeriod(cursor, startDay);
      const [spentMinor, budgetMinor] = await Promise.all([
        repositories.aggregates.totalByKind('expense', currency, period.start, period.endExclusive),
        repositories.budgets.valueAt(null, period.start),
      ]);
      entries.push({
        period,
        budgetMinor,
        spentMinor,
        status: budgetMinor === null ? null : budgetProgress(spentMinor, budgetMinor).status,
      });
      cursor = addDays(period.start, -1);
    }
    return entries;
  }
}
