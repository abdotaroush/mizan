import type { BudgetPeriod } from "@mizan/shared";
import type { Queryable, SqlValue } from "../driver";
import type {
  CategoryBreakdownItem,
  DailyPoint,
  MonthlyPoint,
  PeriodTotals,
} from "../types";

/**
 * Aggregation layer. Every query here is the single definition of "how much
 * did I spend", so the dashboard, reports and budget screens cannot disagree.
 *
 * Conventions:
 *  - soft-deleted rows are always excluded
 *  - only rows in the requested currency are counted
 *  - expenses are net of refunds of the same category
 *  - transfers are excluded from income/expense stats (they move money, they
 *    do not create or destroy it)
 */

const RANGE_CLAUSE = "t.occurred_on >= ? AND t.occurred_on <= ?";

export async function periodTotals(
  db: Queryable,
  period: Pick<BudgetPeriod, "start" | "end">,
  currency: string,
): Promise<PeriodTotals> {
  const row = await db.get<{
    expenseMinor: number;
    incomeMinor: number;
    refundMinor: number;
    transactionCount: number;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor ELSE 0 END), 0) AS expenseMinor,
       COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount_minor ELSE 0 END), 0) AS incomeMinor,
       COALESCE(SUM(CASE WHEN t.type = 'refund' THEN t.amount_minor ELSE 0 END), 0) AS refundMinor,
       COUNT(*) AS transactionCount
     FROM transactions t
     WHERE t.deleted_at IS NULL AND t.currency = ? AND ${RANGE_CLAUSE}`,
    [currency, period.start, period.end],
  );

  const expenseMinor = row?.expenseMinor ?? 0;
  const refundMinor = row?.refundMinor ?? 0;
  return {
    expenseMinor,
    incomeMinor: row?.incomeMinor ?? 0,
    refundMinor,
    netExpenseMinor: expenseMinor - refundMinor,
    transactionCount: row?.transactionCount ?? 0,
  };
}

export async function categoryBreakdown(
  db: Queryable,
  period: Pick<BudgetPeriod, "start" | "end">,
  currency: string,
  kind: "expense" | "income" = "expense",
): Promise<CategoryBreakdownItem[]> {
  const typeFilter = kind === "income" ? "t.type = 'income'" : "t.type IN ('expense','refund')";
  const amountExpr =
    kind === "income"
      ? "t.amount_minor"
      : "(CASE WHEN t.type = 'expense' THEN t.amount_minor ELSE -t.amount_minor END)";

  const rows = await db.all<{
    categoryId: string;
    name: string;
    icon: string;
    color: string;
    totalMinor: number;
    transactionCount: number;
  }>(
    `SELECT c.id AS categoryId, c.name_ar AS name, c.icon, c.color,
            COALESCE(SUM(${amountExpr}), 0) AS totalMinor,
            COUNT(*) AS transactionCount
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     WHERE t.deleted_at IS NULL AND t.currency = ? AND ${RANGE_CLAUSE} AND ${typeFilter}
     GROUP BY c.id
     HAVING COALESCE(SUM(${amountExpr}), 0) <> 0
     ORDER BY totalMinor DESC`,
    [currency, period.start, period.end],
  );

  const grandTotal = rows.reduce((sum, row) => sum + Math.abs(row.totalMinor), 0);
  return rows.map((row) => ({
    categoryId: row.categoryId,
    name: row.name,
    icon: row.icon,
    color: row.color,
    totalMinor: row.totalMinor,
    transactionCount: row.transactionCount,
    percent:
      grandTotal === 0 ? 0 : Math.round((Math.abs(row.totalMinor) * 1000) / grandTotal) / 10,
  }));
}

/** Net spend per day, with zero-filled gaps so charts are continuous. */
export async function dailyTotals(
  db: Queryable,
  period: Pick<BudgetPeriod, "start" | "end">,
  currency: string,
): Promise<DailyPoint[]> {
  const rows = await db.all<{ date: string; totalMinor: number; count: number }>(
    `SELECT t.occurred_on AS date,
            COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor
                              ELSE -t.amount_minor END), 0) AS totalMinor,
            COUNT(*) AS count
     FROM transactions t
     WHERE t.deleted_at IS NULL AND t.currency = ? AND ${RANGE_CLAUSE}
       AND t.type IN ('expense','refund')
     GROUP BY t.occurred_on
     ORDER BY t.occurred_on`,
    [currency, period.start, period.end],
  );

  const byDate = new Map(rows.map((row) => [row.date, row]));
  const out: DailyPoint[] = [];
  const start = Date.parse(`${period.start}T00:00:00Z`);
  const end = Date.parse(`${period.end}T00:00:00Z`);
  for (let cursor = start; cursor <= end; cursor += 86_400_000) {
    const date = new Date(cursor).toISOString().slice(0, 10);
    const row = byDate.get(date);
    out.push({ date, totalMinor: row?.totalMinor ?? 0, count: row?.count ?? 0 });
  }
  return out;
}

export async function monthlyTotals(
  db: Queryable,
  periods: readonly BudgetPeriod[],
  currency: string,
): Promise<MonthlyPoint[]> {
  const out: MonthlyPoint[] = [];
  for (const period of periods) {
    const totals = await periodTotals(db, period, currency);
    out.push({
      periodKey: period.key,
      expenseMinor: totals.expenseMinor,
      incomeMinor: totals.incomeMinor,
      netExpenseMinor: totals.netExpenseMinor,
    });
  }
  return out;
}

export async function biggestExpenseDay(
  db: Queryable,
  period: Pick<BudgetPeriod, "start" | "end">,
  currency: string,
): Promise<DailyPoint | null> {
  const row = await db.get<{ date: string; totalMinor: number; count: number }>(
    `SELECT t.occurred_on AS date,
            COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount_minor
                              ELSE -t.amount_minor END), 0) AS totalMinor,
            COUNT(*) AS count
     FROM transactions t
     WHERE t.deleted_at IS NULL AND t.currency = ? AND ${RANGE_CLAUSE}
       AND t.type IN ('expense','refund')
     GROUP BY t.occurred_on
     ORDER BY totalMinor DESC
     LIMIT 1`,
    [currency, period.start, period.end],
  );
  if (!row || row.totalMinor <= 0) return null;
  return row;
}

/** Net worth across all accounts in the given currency. */
export async function totalBalance(db: Queryable, currency: string): Promise<number> {
  const row = await db.get<{ balance: number }>(
    `SELECT
       COALESCE(SUM(a.opening_balance_minor), 0)
       + COALESCE((
           SELECT SUM(CASE t.type
                        WHEN 'income' THEN t.amount_minor
                        WHEN 'expense' THEN -t.amount_minor
                        WHEN 'refund' THEN t.amount_minor
                        ELSE 0 END)
           FROM transactions t
           WHERE t.deleted_at IS NULL AND t.currency = ?
         ), 0) AS balance
     FROM accounts a
     WHERE a.deleted_at IS NULL AND a.is_archived = 0 AND a.currency = ?`,
    [currency, currency],
  );
  return row?.balance ?? 0;
}

export async function incomeByCategory(
  db: Queryable,
  period: Pick<BudgetPeriod, "start" | "end">,
  currency: string,
): Promise<CategoryBreakdownItem[]> {
  return categoryBreakdown(db, period, currency, "income");
}

export async function countInRange(
  db: Queryable,
  period: Pick<BudgetPeriod, "start" | "end">,
  currency: string,
): Promise<number> {
  const row = await db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM transactions t
     WHERE t.deleted_at IS NULL AND t.currency = ? AND ${RANGE_CLAUSE}`,
    [currency, period.start, period.end],
  );
  return row?.count ?? 0;
}

export const _internal = { RANGE_CLAUSE } satisfies Record<string, string>;
export type { SqlValue };
