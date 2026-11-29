import { ratioBasisPoints } from '@mizan/shared';
import type { SqlExecutor } from '../database';
import { readMinor } from '../sql';
import type { CategoryShare, DailyPoint } from '../types';

interface CategoryTotalRow {
  category_id: string;
  name: string;
  icon: string;
  color: string;
  total_minor: number;
}

export function createAggregatesRepository(executor: SqlExecutor) {
  return { totalByKind, totalByCategory, totalByDay, categoryTotal };

  async function totalByKind(
    kind: 'income' | 'expense',
    currency: string,
    fromDate: string,
    toDateExclusive: string,
  ): Promise<number> {
    const row = await executor.first<{ total: number }>(
      `SELECT COALESCE(SUM(t.amount_minor), 0) AS total
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE t.deleted_at IS NULL AND t.kind = ? AND a.currency = ?
         AND t.occurred_on >= ? AND t.occurred_on < ?`,
      [kind, currency, fromDate, toDateExclusive],
    );
    return readMinor(row?.total ?? 0);
  }

  async function categoryTotal(
    categoryId: string,
    currency: string,
    fromDate: string,
    toDateExclusive: string,
  ): Promise<number> {
    const row = await executor.first<{ total: number }>(
      `SELECT COALESCE(SUM(t.amount_minor), 0) AS total
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE t.deleted_at IS NULL AND t.category_id = ? AND a.currency = ?
         AND t.occurred_on >= ? AND t.occurred_on < ?`,
      [categoryId, currency, fromDate, toDateExclusive],
    );
    return readMinor(row?.total ?? 0);
  }

  async function totalByCategory(
    kind: 'income' | 'expense',
    currency: string,
    fromDate: string,
    toDateExclusive: string,
  ): Promise<CategoryShare[]> {
    const rows = await executor.all<CategoryTotalRow>(
      `SELECT c.id AS category_id, c.name, c.icon, c.color, SUM(t.amount_minor) AS total_minor
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
       JOIN categories c ON c.id = t.category_id
       WHERE t.deleted_at IS NULL AND t.kind = ? AND a.currency = ?
         AND t.occurred_on >= ? AND t.occurred_on < ?
       GROUP BY c.id, c.name, c.icon, c.color
       ORDER BY total_minor DESC, c.name`,
      [kind, currency, fromDate, toDateExclusive],
    );
    const totals = rows.map((row) => readMinor(row.total_minor));
    const grandTotal = totals.reduce((sum, value) => sum + value, 0);
    return rows.map((row, index) => ({
      categoryId: row.category_id,
      name: row.name,
      icon: row.icon,
      color: row.color,
      totalMinor: totals[index] as number,
      shareBasisPoints: grandTotal > 0 ? ratioBasisPoints(totals[index] as number, grandTotal) : 0,
    }));
  }

  async function totalByDay(
    kind: 'income' | 'expense',
    currency: string,
    fromDate: string,
    toDateExclusive: string,
  ): Promise<DailyPoint[]> {
    const rows = await executor.all<{ date: string; total_minor: number }>(
      `SELECT t.occurred_on AS date, SUM(t.amount_minor) AS total_minor
       FROM transactions t JOIN accounts a ON a.id = t.account_id
       WHERE t.deleted_at IS NULL AND t.kind = ? AND a.currency = ?
         AND t.occurred_on >= ? AND t.occurred_on < ?
       GROUP BY t.occurred_on ORDER BY t.occurred_on`,
      [kind, currency, fromDate, toDateExclusive],
    );
    return rows.map((row) => ({ date: row.date, totalMinor: readMinor(row.total_minor) }));
  }
}
