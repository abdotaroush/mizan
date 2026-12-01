import { MAX_TRANSACTION_MINOR, MoneyError, getCurrency, reDenominateMinor } from '@mizan/shared';
import type { Database, DataDependencies } from '../database';
import { createRepositories } from '../repositories';

export interface CurrencyChangeSummary {
  from: string;
  to: string;
  transactions: number;
  accounts: number;
  budgets: number;
  rounded: number;
}

interface AmountRow {
  id: string;
  amount_minor: number;
}

interface AccountAmountRow {
  id: string;
  opening_balance_minor: number;
}

/**
 * Change the app currency without any exchange rate. Every stored amount is
 * re-denominated so its numeric value stays the same (1.250 LYD becomes 1.25
 * USD), which is what a user correcting the currency chosen at setup expects.
 * Amounts that lose decimals are rounded, and the summary reports how many.
 */
export function createCurrencyService(database: Database, dependencies: DataDependencies) {
  return { change };

  async function change(newCurrencyCode: string): Promise<CurrencyChangeSummary> {
    getCurrency(newCurrencyCode);

    return database.transaction(async (executor) => {
      const repositories = createRepositories(executor, dependencies);
      const settings = await repositories.settings.getAll();
      const from = settings.mainCurrency;
      if (from === newCurrencyCode) {
        return { from, to: from, transactions: 0, accounts: 0, budgets: 0, rounded: 0 };
      }

      const fromExponent = getCurrency(from).exponent;
      const toExponent = getCurrency(newCurrencyCode).exponent;
      const droppedFractionDivisor =
        toExponent < fromExponent ? 10 ** (fromExponent - toExponent) : null;

      const transactionRows = await executor.all<AmountRow>(
        'SELECT id, amount_minor FROM transactions',
      );
      const accountRows = await executor.all<AccountAmountRow>(
        'SELECT id, opening_balance_minor FROM accounts',
      );
      const budgetRows = await executor.all<AmountRow>('SELECT id, amount_minor FROM budgets');

      let rounded = 0;
      const convert = (value: number, minimumOne = false): number => {
        let next = reDenominateMinor(value, from, newCurrencyCode);
        if (minimumOne && value !== 0 && next === 0) {
          // Keep a nonzero amount visible after losing decimals instead of
          // inserting 0, which the transactions/budgets CHECK constraints reject.
          next = value > 0 ? 1 : -1;
          rounded += 1;
        } else if (droppedFractionDivisor !== null && value % droppedFractionDivisor !== 0) {
          rounded += 1;
        }
        if (Math.abs(next) > MAX_TRANSACTION_MINOR) {
          throw new MoneyError('OUT_OF_RANGE', 'Amount exceeds the maximum after re-denominating');
        }
        return next;
      };

      const transactions = transactionRows.map((row) => ({
        id: row.id,
        amountMinor: convert(row.amount_minor, true),
      }));
      const accounts = accountRows.map((row) => ({
        id: row.id,
        openingBalanceMinor: convert(row.opening_balance_minor),
      }));
      const budgets = budgetRows.map((row) => ({
        id: row.id,
        amountMinor: convert(row.amount_minor, true),
      }));

      for (const row of transactions) {
        await executor.run('UPDATE transactions SET amount_minor = ? WHERE id = ?', [
          row.amountMinor,
          row.id,
        ]);
      }
      for (const row of accounts) {
        await executor.run(
          'UPDATE accounts SET opening_balance_minor = ?, currency = ? WHERE id = ?',
          [row.openingBalanceMinor, newCurrencyCode, row.id],
        );
      }
      for (const row of budgets) {
        await executor.run('UPDATE budgets SET amount_minor = ? WHERE id = ?', [
          row.amountMinor,
          row.id,
        ]);
      }
      await repositories.settings.set('mainCurrency', newCurrencyCode);

      return {
        from,
        to: newCurrencyCode,
        transactions: transactions.length,
        accounts: accounts.length,
        budgets: budgets.length,
        rounded,
      };
    });
  }
}
