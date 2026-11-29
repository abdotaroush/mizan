import {
  budgetProgress,
  divideRound,
  getBudgetPeriod,
  getPreviousPeriod,
  addDays,
} from '@mizan/shared';
import type { LocalDate, Period } from '@mizan/shared';
import type { DataDependencies, Database } from '../database';
import { createRepositories } from '../repositories';
import type { CategoryBudgetProgress, PeriodReport, TrendPoint } from '../types';
import { elapsedDaysIn, fillDailySeries, groupByWeek } from './periods';

export function createReportsService(database: Database, dependencies: DataDependencies) {
  return { getPeriodReport, getTrend };

  async function getPeriodReport(referenceDate?: LocalDate): Promise<PeriodReport> {
    const repositories = createRepositories(database, dependencies);
    const settings = await repositories.settings.getAll();
    const today = dependencies.today();
    const reference = referenceDate ?? today;
    const currency = settings.mainCurrency;
    const period = getBudgetPeriod(reference, settings.budgetStartDay);
    const previousPeriod = getPreviousPeriod(reference, settings.budgetStartDay);
    const aggregates = repositories.aggregates;

    const [
      expenseMinor,
      incomeMinor,
      previousExpenseMinor,
      previousIncomeMinor,
      expenseByCategory,
      incomeByCategory,
      dailyTotals,
      overallAmount,
      categoryValues,
    ] = await Promise.all([
      aggregates.totalByKind('expense', currency, period.start, period.endExclusive),
      aggregates.totalByKind('income', currency, period.start, period.endExclusive),
      aggregates.totalByKind(
        'expense',
        currency,
        previousPeriod.start,
        previousPeriod.endExclusive,
      ),
      aggregates.totalByKind('income', currency, previousPeriod.start, previousPeriod.endExclusive),
      aggregates.totalByCategory('expense', currency, period.start, period.endExclusive),
      aggregates.totalByCategory('income', currency, period.start, period.endExclusive),
      aggregates.totalByDay('expense', currency, period.start, period.endExclusive),
      repositories.budgets.valueAt(null, period.start),
      repositories.budgets.categoryValuesAt(period.start),
    ]);

    const countedDays = elapsedDaysIn(period, today);
    const lastDayToShow = today < period.endExclusive ? addDays(today, 1) : period.endExclusive;
    const daily = fillDailySeries(dailyTotals, period.start, maxDate(period.start, lastDayToShow));

    const categoryBudgets: CategoryBudgetProgress[] = [];
    for (const value of categoryValues) {
      const category = await repositories.categories.getById(value.categoryId);
      if (!category) continue;
      const spentMinor = await aggregates.categoryTotal(
        value.categoryId,
        currency,
        period.start,
        period.endExclusive,
      );
      categoryBudgets.push({
        categoryId: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        progress: budgetProgress(spentMinor, value.amountMinor),
      });
    }
    categoryBudgets.sort(
      (first, second) => second.progress.usedBasisPoints - first.progress.usedBasisPoints,
    );

    return {
      currency,
      period,
      isCurrentPeriod: today >= period.start && today < period.endExclusive,
      countedDays,
      expenseMinor,
      incomeMinor,
      netMinor: incomeMinor - expenseMinor,
      averageDailyExpenseMinor: countedDays > 0 ? divideRound(expenseMinor, countedDays) : 0,
      expenseByCategory,
      incomeByCategory,
      topCategories: expenseByCategory.slice(0, 3),
      daily,
      weekly: groupByWeek(daily),
      previousPeriod,
      previousExpenseMinor,
      previousIncomeMinor,
      overallBudget: overallAmount === null ? null : budgetProgress(expenseMinor, overallAmount),
      categoryBudgets,
    };
  }

  async function getTrend(count = 6, referenceDate?: LocalDate): Promise<TrendPoint[]> {
    const repositories = createRepositories(database, dependencies);
    const settings = await repositories.settings.getAll();
    const reference = referenceDate ?? dependencies.today();
    const currency = settings.mainCurrency;

    const periods: Period[] = [];
    let cursor = reference;
    for (let index = 0; index < count; index++) {
      const period = getBudgetPeriod(cursor, settings.budgetStartDay);
      periods.push(period);
      cursor = addDays(period.start, -1);
    }
    periods.reverse();

    const points: TrendPoint[] = [];
    for (const period of periods) {
      const [incomeMinor, expenseMinor] = await Promise.all([
        repositories.aggregates.totalByKind('income', currency, period.start, period.endExclusive),
        repositories.aggregates.totalByKind('expense', currency, period.start, period.endExclusive),
      ]);
      points.push({ period, incomeMinor, expenseMinor });
    }
    return points;
  }
}

function maxDate(first: string, second: string): string {
  return first > second ? first : second;
}
