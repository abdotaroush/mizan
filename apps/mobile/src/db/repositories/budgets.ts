import { ratioPercent } from "@mizan/shared";
import { budgetInputSchema, type BudgetInput } from "@mizan/shared";
import { newId } from "@/core/random";
import type { Database, Queryable } from "../driver";
import type { Budget, BudgetProgress, PeriodTotals } from "../types";
import { categoryBreakdown, periodTotals } from "./reports";

export async function listBudgets(db: Queryable): Promise<Budget[]> {
  const rows = await db.all<{
    id: string;
    scope: "total" | "category";
    categoryId: string | null;
    limitMinor: number;
    currency: string;
    periodKey: string | null;
    createdAt: string;
    updatedAt: string;
  }>(
    `SELECT id, scope, category_id AS categoryId, limit_minor AS limitMinor, currency,
            period_key AS periodKey, created_at AS createdAt, updated_at AS updatedAt
     FROM budgets WHERE deleted_at IS NULL
     ORDER BY scope, created_at`,
  );
  return rows;
}

/**
 * A budget row with `period_key = NULL` is the standing default; a row with a
 * specific period overrides it for that period only. This lets the user keep a
 * monthly budget while adjusting a single month.
 */
function pickEffective(rows: readonly Budget[], periodKey: string): Budget[] {
  const byScope = new Map<string, Budget>();
  for (const row of rows) {
    const key = `${row.scope}:${row.categoryId ?? ""}`;
    const existing = byScope.get(key);
    if (!existing) {
      byScope.set(key, row);
      continue;
    }
    const existingIsSpecific = existing.periodKey === periodKey;
    const candidateIsSpecific = row.periodKey === periodKey;
    if (candidateIsSpecific && !existingIsSpecific) byScope.set(key, row);
    else if (!candidateIsSpecific && existing.periodKey === null) {
      // keep the first default; nothing to do
    }
  }
  return [...byScope.values()];
}

export interface BudgetOverview {
  totals: PeriodTotals;
  total: BudgetProgress | null;
  categories: BudgetProgress[];
}

export async function getBudgetOverview(
  db: Queryable,
  period: { key: string; start: string; end: string },
  currency: string,
): Promise<BudgetOverview> {
  const [budgets, totals, breakdown] = await Promise.all([
    listBudgets(db),
    periodTotals(db, period, currency),
    categoryBreakdown(db, period, currency, "expense"),
  ]);

  const effective = pickEffective(budgets, period.key).filter((b) => b.currency === currency);
  const spentByCategory = new Map(breakdown.map((item) => [item.categoryId, item]));

  const progressFor = (budget: Budget, spentMinor: number): BudgetProgress => ({
    budget,
    spentMinor,
    remainingMinor: budget.limitMinor - spentMinor,
    percent: ratioPercent(Math.max(spentMinor, 0), budget.limitMinor) ?? 0,
    isOver: spentMinor > budget.limitMinor,
  });

  const totalBudget = effective.find((b) => b.scope === "total") ?? null;
  const categoryBudgets = effective.filter((b) => b.scope === "category");

  const categories: BudgetProgress[] = categoryBudgets
    .map((budget) => {
      const item = budget.categoryId ? spentByCategory.get(budget.categoryId) : undefined;
      const progress = progressFor(budget, item?.totalMinor ?? 0);
      return {
        ...progress,
        categoryName: item?.name ?? null,
        categoryColor: item?.color ?? null,
        categoryIcon: item?.icon ?? null,
      };
    })
    .sort((a, b) => b.percent - a.percent);

  return {
    totals,
    total: totalBudget ? progressFor(totalBudget, totals.netExpenseMinor) : null,
    categories,
  };
}

export async function upsertBudget(
  db: Database,
  input: BudgetInput,
  now: string = new Date().toISOString(),
): Promise<Budget> {
  const value = budgetInputSchema.parse(input);
  const categoryId = value.scope === "category" ? (value.categoryId ?? null) : null;
  const periodKey = value.periodKey ?? null;

  return db.transaction(async (tx) => {
    const existing = await tx.get<{ id: string }>(
      `SELECT id FROM budgets
       WHERE deleted_at IS NULL AND scope = ?
         AND IFNULL(category_id, '') = IFNULL(?, '')
         AND IFNULL(period_key, '') = IFNULL(?, '')`,
      [value.scope, categoryId, periodKey],
    );

    if (existing) {
      await tx.run(
        `UPDATE budgets SET limit_minor = ?, currency = ?, updated_at = ?,
           version = version + 1, sync_status = 'pending'
         WHERE id = ?`,
        [value.limitMinor, value.currency, now, existing.id],
      );
      const updated = await tx.get<Budget>(
        `SELECT id, scope, category_id AS categoryId, limit_minor AS limitMinor, currency,
                period_key AS periodKey, created_at AS createdAt, updated_at AS updatedAt
         FROM budgets WHERE id = ?`,
        [existing.id],
      );
      if (!updated) throw new Error("فشل تحديث الميزانية");
      return updated;
    }

    const id = newId();
    await tx.run(
      `INSERT INTO budgets (id, scope, category_id, limit_minor, currency, period_key,
         created_at, updated_at, sync_status, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1)`,
      [id, value.scope, categoryId, value.limitMinor, value.currency, periodKey, now, now],
    );
    const created = await tx.get<Budget>(
      `SELECT id, scope, category_id AS categoryId, limit_minor AS limitMinor, currency,
              period_key AS periodKey, created_at AS createdAt, updated_at AS updatedAt
       FROM budgets WHERE id = ?`,
      [id],
    );
    if (!created) throw new Error("فشل إنشاء الميزانية");
    return created;
  });
}

export async function deleteBudget(
  db: Database,
  id: string,
  now: string = new Date().toISOString(),
): Promise<void> {
  const result = await db.run(
    `UPDATE budgets SET deleted_at = ?, updated_at = ?, version = version + 1,
       sync_status = 'pending' WHERE id = ? AND deleted_at IS NULL`,
    [now, now, id],
  );
  if (result.changes === 0) throw new Error("الميزانية غير موجودة");
}

/** Budget status used for warnings (70% / 90% / exceeded). */
export function budgetStatus(progress: BudgetProgress): "ok" | "warning" | "critical" | "over" {
  if (progress.isOver) return "over";
  if (progress.percent >= 90) return "critical";
  if (progress.percent >= 70) return "warning";
  return "ok";
}
