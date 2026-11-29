import { MAX_TRANSACTION_MINOR, isValidLocalDate } from '@mizan/shared';
import type { DataDependencies, SqlExecutor } from '../database';
import { DataError } from '../errors';
import { readMinor } from '../sql';

export interface CategoryBudgetValue {
  categoryId: string;
  amountMinor: number;
}

export function createBudgetsRepository(executor: SqlExecutor, dependencies: DataDependencies) {
  return { valueAt, categoryValuesAt, set };

  async function valueAt(categoryId: string | null, periodStart: string): Promise<number | null> {
    const row = await executor.first<{ amount_minor: number }>(
      `SELECT amount_minor FROM budgets
       WHERE deleted_at IS NULL AND COALESCE(category_id, '') = ? AND effective_from <= ?
       ORDER BY effective_from DESC LIMIT 1`,
      [categoryId ?? '', periodStart],
    );
    if (!row) return null;
    const amount = readMinor(row.amount_minor);
    return amount > 0 ? amount : null;
  }

  async function categoryValuesAt(periodStart: string): Promise<CategoryBudgetValue[]> {
    const rows = await executor.all<{ category_id: string; amount_minor: number }>(
      `SELECT b.category_id, b.amount_minor FROM budgets b
       WHERE b.deleted_at IS NULL AND b.category_id IS NOT NULL AND b.amount_minor > 0
         AND b.effective_from = (
           SELECT MAX(inner_budget.effective_from) FROM budgets inner_budget
           WHERE inner_budget.deleted_at IS NULL
             AND inner_budget.category_id = b.category_id
             AND inner_budget.effective_from <= ?
         )`,
      [periodStart],
    );
    return rows.map((row) => ({
      categoryId: row.category_id,
      amountMinor: readMinor(row.amount_minor),
    }));
  }

  async function set(categoryId: string | null, amountMinor: number, effectiveFrom: string) {
    if (
      !Number.isSafeInteger(amountMinor) ||
      amountMinor < 0 ||
      amountMinor > MAX_TRANSACTION_MINOR
    ) {
      throw new DataError('VALIDATION', 'Budget amount is out of range');
    }
    if (!isValidLocalDate(effectiveFrom)) throw new DataError('VALIDATION', 'Invalid date');
    if (categoryId !== null) {
      const category = await executor.first<{ kind: string }>(
        'SELECT kind FROM categories WHERE id = ? AND deleted_at IS NULL',
        [categoryId],
      );
      if (!category) throw new DataError('NOT_FOUND', 'Category not found');
      if (category.kind !== 'expense') {
        throw new DataError('VALIDATION', 'Only expense categories can have budgets');
      }
    }

    const timestamp = dependencies.now();
    const existing = await executor.first<{ id: string }>(
      `SELECT id FROM budgets
       WHERE deleted_at IS NULL AND COALESCE(category_id, '') = ? AND effective_from = ?`,
      [categoryId ?? '', effectiveFrom],
    );
    if (existing) {
      await executor.run('UPDATE budgets SET amount_minor = ?, updated_at = ? WHERE id = ?', [
        amountMinor,
        timestamp,
        existing.id,
      ]);
      return;
    }
    await executor.run(
      `INSERT INTO budgets (id, category_id, amount_minor, effective_from, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [dependencies.newId(), categoryId, amountMinor, effectiveFrom, timestamp, timestamp],
    );
  }
}
