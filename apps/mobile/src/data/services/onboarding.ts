import { MAX_TRANSACTION_MINOR, getBudgetPeriod, getCurrency } from '@mizan/shared';
import type { DataDependencies, Database } from '../database';
import { DataError } from '../errors';
import { createRepositories } from '../repositories';

export interface OnboardingInput {
  currency: string;
  accountName: string;
  openingBalanceMinor: number;
  monthlyBudgetMinor: number | null;
  budgetStartDay: number;
}

export function createOnboardingService(database: Database, dependencies: DataDependencies) {
  return { complete };

  async function complete(input: OnboardingInput): Promise<void> {
    getCurrency(input.currency);
    const budget = input.monthlyBudgetMinor;
    if (
      budget !== null &&
      (!Number.isSafeInteger(budget) || budget <= 0 || budget > MAX_TRANSACTION_MINOR)
    ) {
      throw new DataError('VALIDATION', 'Monthly budget must be greater than zero');
    }

    await database.transaction(async (executor) => {
      const repositories = createRepositories(executor, dependencies);
      const current = await repositories.settings.getAll();
      if (current.onboarded) throw new DataError('CONFLICT', 'Setup was already completed');

      await repositories.categories.seedDefaults();
      await repositories.accounts.create({
        name: input.accountName,
        kind: 'cash',
        currency: input.currency,
        openingBalanceMinor: input.openingBalanceMinor,
      });
      await repositories.settings.setMany({
        mainCurrency: input.currency,
        budgetStartDay: input.budgetStartDay,
        onboarded: true,
      });
      if (budget !== null) {
        const period = getBudgetPeriod(dependencies.today(), input.budgetStartDay);
        await repositories.budgets.set(null, budget, period.start);
      }
    });
  }
}
