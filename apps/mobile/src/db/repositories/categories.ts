import { categoryInputSchema, type CategoryInput } from "@mizan/shared";
import { newId } from "@/core/random";
import type { Database, Queryable } from "../driver";
import type { Category, CategoryKind, CategoryWithUsage } from "../types";

interface CategoryRow {
  id: string;
  kind: CategoryKind;
  nameAr: string;
  icon: string;
  color: string;
  isSystem: number;
  isArchived: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  usageCount?: number;
  recentTotalMinor?: number;
}

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    kind: row.kind,
    nameAr: row.nameAr,
    icon: row.icon,
    color: row.color,
    isSystem: row.isSystem === 1,
    isArchived: row.isArchived === 1,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export interface ListCategoriesOptions {
  kind?: CategoryKind;
  includeArchived?: boolean;
  /** Attach usage stats (transaction count + last-30-day total). */
  withUsage?: boolean;
  /** Reference date for the 30-day usage window. */
  today?: string;
}

export async function listCategories(
  db: Queryable,
  options: ListCategoriesOptions = {},
): Promise<CategoryWithUsage[]> {
  const where: string[] = ["c.deleted_at IS NULL"];
  const params: (string | number)[] = [];

  if (options.kind) {
    where.push("c.kind = ?");
    params.push(options.kind);
  }
  if (!options.includeArchived) {
    where.push("c.is_archived = 0");
  }

  const usageSelect = options.withUsage
    ? `,
      (SELECT COUNT(*) FROM transactions t
        WHERE t.category_id = c.id AND t.deleted_at IS NULL
          AND t.occurred_on <= ?) AS usageCount,
      (SELECT COALESCE(SUM(
                CASE WHEN t.type = 'refund' THEN -t.amount_minor
                     ELSE t.amount_minor END), 0)
         FROM transactions t
        WHERE t.category_id = c.id AND t.deleted_at IS NULL
          AND t.occurred_on >= ? AND t.occurred_on <= ?
          AND ((c.kind = 'income' AND t.type = 'income')
            OR (c.kind = 'expense' AND t.type IN ('expense', 'refund')))
      ) AS recentTotalMinor`
    : `, 0 AS usageCount, 0 AS recentTotalMinor`;

  const usageParams: (string | number)[] = [];
  if (options.withUsage) {
    const today = options.today ?? new Date().toISOString().slice(0, 10);
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 30);
    const from = d.toISOString().slice(0, 10);
    // 1) "not in the future" for usage, 2) window start, 3) window end.
    // The previous version ignored both the future bound and the category
    // kind, so a future-dated row counted and income totals leaked into
    // expense categories.
    usageParams.push(today, from, today);
  }

  const rows = await db.all<CategoryRow>(
    `SELECT c.id, c.kind, c.name_ar AS nameAr, c.icon, c.color, c.is_system AS isSystem,
            c.is_archived AS isArchived, c.sort_order AS sortOrder,
            c.created_at AS createdAt, c.updated_at AS updatedAt
            ${usageSelect}
     FROM categories c
     WHERE ${where.join(" AND ")}
     ORDER BY c.kind, c.is_archived, c.sort_order, c.name_ar`,
    [...usageParams, ...params],
  );

  return rows.map((row) => ({
    ...toCategory(row),
    usageCount: row.usageCount ?? 0,
    recentTotalMinor: row.recentTotalMinor ?? 0,
  }));
}

export async function getCategory(db: Queryable, id: string): Promise<Category | null> {
  const row = await db.get<CategoryRow>(
    `SELECT id, kind, name_ar AS nameAr, icon, color, is_system AS isSystem,
            is_archived AS isArchived, sort_order AS sortOrder,
            created_at AS createdAt, updated_at AS updatedAt
     FROM categories WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return row ? toCategory(row) : null;
}

export async function createCategory(
  db: Database,
  input: CategoryInput,
  now: string = new Date().toISOString(),
): Promise<Category> {
  const value = categoryInputSchema.parse(input);
  const id = newId();

  await db.transaction(async (tx) => {
    const max = await tx.get<{ next: number }>(
      "SELECT COALESCE(MAX(sort_order), 0) + 10 AS next FROM categories WHERE kind = ?",
      [value.kind],
    );
    await tx.run(
      `INSERT INTO categories (id, kind, name_ar, icon, color, is_system, sort_order, is_archived,
         created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, 0, ?, ?)`,
      [id, value.kind, value.nameAr, value.icon, value.color, value.sortOrder ?? max?.next ?? 10, now, now],
    );
  });

  const created = await getCategory(db, id);
  if (!created) throw new Error("Category insert failed");
  return created;
}

export interface CategoryPatch {
  nameAr?: string;
  icon?: string;
  color?: string;
  sortOrder?: number;
}

export async function updateCategory(
  db: Database,
  id: string,
  patch: CategoryPatch,
  now: string = new Date().toISOString(),
): Promise<Category> {
  const current = await getCategory(db, id);
  if (!current) throw new Error("التصنيف غير موجود");

  const next = { ...current, ...patch };
  const parsed = categoryInputSchema.parse({
    kind: current.kind,
    nameAr: next.nameAr,
    icon: next.icon,
    color: next.color,
    sortOrder: next.sortOrder,
  });

  await db.run(
    `UPDATE categories
       SET name_ar = ?, icon = ?, color = ?, sort_order = ?, updated_at = ?,
           version = version + 1, sync_status = 'pending'
     WHERE id = ? AND deleted_at IS NULL`,
    [parsed.nameAr, parsed.icon, parsed.color, parsed.sortOrder ?? current.sortOrder, now, id],
  );

  const updated = await getCategory(db, id);
  if (!updated) throw new Error("التصنيف غير موجود");
  return updated;
}

/**
 * Archiving (never deleting) keeps historical transactions intact and their
 * reports readable, while hiding the category from new entries.
 */
export async function setCategoryArchived(
  db: Database,
  id: string,
  archived: boolean,
  now: string = new Date().toISOString(),
): Promise<void> {
  const category = await getCategory(db, id);
  if (!category) throw new Error("التصنيف غير موجود");

  if (archived) {
    const remaining = await db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM categories
       WHERE kind = ? AND is_archived = 0 AND deleted_at IS NULL AND id <> ?`,
      [category.kind, id],
    );
    if ((remaining?.count ?? 0) === 0) {
      throw new Error("لا يمكن أرشفة آخر تصنيف في هذا النوع");
    }
  }

  await db.run(
    `UPDATE categories SET is_archived = ?, updated_at = ?, version = version + 1,
       sync_status = 'pending' WHERE id = ?`,
    [archived ? 1 : 0, now, id],
  );
}

export async function reorderCategories(
  db: Database,
  orderedIds: readonly string[],
  now: string = new Date().toISOString(),
): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [index, id] of orderedIds.entries()) {
      await tx.run(
        `UPDATE categories SET sort_order = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [(index + 1) * 10, now, id],
      );
    }
  });
}
