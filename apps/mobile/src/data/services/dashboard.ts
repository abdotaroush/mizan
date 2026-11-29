import {
  addDays,
  budgetProgress,
  dailyAllowance,
  daysBetween,
  getBudgetPeriod,
  getPreviousPeriod,
  ratioBasisPoints,
  sumMinor,
} from '@mizan/shared';
import type { DataDependencies, Database } from '../database';
import { createRepositories } from '../repositories';
import type { DashboardData } from '../types';
import { elapsedDaysIn, fillDailySeries } from './periods';

const RECENT_COUNT = 6;

export function createDashboardService(database: Database, dependencies: DataDependencies) {
  return { getDashboard };

  async function getDashboard(): Promise<DashboardData> {
    const repositories = createRepositories(database, dependencies);
    const settings = await repositories.settings.getAll();
    const today = dependencies.today();
    const currency = settings.mainCurrency;
    const period = getBudgetPeriod(today, settings.budgetStartDay);
    const previousPeriod = getPreviousPeriod(today, settings.budgetStartDay);
    const elapsedDays = elapsedDaysIn(period, today);
    const daysLeft = daysBetween(today, period.endExclusive);
    const tomorrow = addDays(today, 1);
    const aggregates = repositories.aggregates;

    const previousComparableEnd = minDate(
      addDays(previousPeriod.start, elapsedDays),
      previousPeriod.endExclusive,
    );

    const [
      expenseMinor,
      incomeMinor,
      expenseToDateMinor,
      previousToDateMinor,
      categories,
      dailyTotals,
      recent,
      accounts,
      budgetAmount,
    ] = await Promise.all([
      aggregates.totalByKind('expense', currency, period.start, period.endExclusive),
      aggregates.totalByKind('income', currency, period.start, period.endExclusive),
      aggregates.totalByKind('expense', currency, period.start, tomorrow),
      aggregates.totalByKind('expense', currency, previousPeriod.start, previousComparableEnd),
      aggregates.totalByCategory('expense', currency, period.start, period.endExclusive),
      aggregates.totalByDay('expense', currency, period.start, period.endExclusive),
      repositories.transactions.list({ currency, limit: RECENT_COUNT }),
      repositories.accounts.listWithBalances(),
      repositories.budgets.valueAt(null, period.start),
    ]);

    const balanceMinor = sumMinor(
      accounts
        .filter((account) => account.currency === currency)
        .map((account) => account.balanceMinor),
    );
    const budget = budgetAmount === null ? null : budgetProgress(expenseMinor, budgetAmount);
    const changeBasisPoints =
      previousToDateMinor > 0
        ? ratioBasisPoints(expenseToDateMinor, previousToDateMinor) - 10000
        : null;

    return {
      currency,
      period,
      today,
      elapsedDays,
      daysLeft,
      expenseMinor,
      incomeMinor,
      balanceMinor,
      budget,
      dailyAllowanceMinor: budget ? dailyAllowance(budget.remainingMinor, daysLeft) : null,
      categories,
      recent,
      daily: fillDailySeries(dailyTotals, period.start, tomorrow),
      previousToDateMinor,
      changeBasisPoints,
    };
  }
}

function minDate(first: string, second: string): string {
  return first < second ? first : second;
}
