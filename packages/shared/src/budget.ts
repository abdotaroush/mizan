import { MoneyError, subMinor } from './money';

export type BudgetStatus = 'ok' | 'warning' | 'over';

export interface BudgetProgress {
  spentMinor: number;
  budgetMinor: number;
  remainingMinor: number;
  usedBasisPoints: number;
  status: BudgetStatus;
}

export const DEFAULT_WARN_AT_BASIS_POINTS = 8000;

export function budgetProgress(
  spentMinor: number,
  budgetMinor: number,
  warnAtBasisPoints: number = DEFAULT_WARN_AT_BASIS_POINTS,
): BudgetProgress {
  if (!Number.isSafeInteger(spentMinor) || spentMinor < 0) {
    throw new MoneyError('INVALID_AMOUNT', 'Spent must be a non-negative integer');
  }
  if (!Number.isSafeInteger(budgetMinor) || budgetMinor <= 0) {
    throw new MoneyError('NOT_POSITIVE', 'Budget must be greater than zero');
  }

  const spentUnits = BigInt(spentMinor);
  const budgetUnits = BigInt(budgetMinor);
  const reachedWarning = spentUnits * 10000n >= BigInt(warnAtBasisPoints) * budgetUnits;

  let status: BudgetStatus = 'ok';
  if (spentUnits > budgetUnits) status = 'over';
  else if (reachedWarning) status = 'warning';

  return {
    spentMinor,
    budgetMinor,
    remainingMinor: subMinor(budgetMinor, spentMinor),
    usedBasisPoints: Number((spentUnits * 20000n + budgetUnits) / (2n * budgetUnits)),
    status,
  };
}

export function dailyAllowance(remainingMinor: number, daysLeft: number): number {
  if (!Number.isSafeInteger(remainingMinor)) {
    throw new MoneyError('INVALID_AMOUNT', 'Remaining must be an integer');
  }
  if (!Number.isInteger(daysLeft) || daysLeft < 1) {
    throw new MoneyError('INVALID_AMOUNT', 'Days left must be at least 1');
  }
  if (remainingMinor <= 0) return 0;
  return Math.floor(remainingMinor / daysLeft);
}
