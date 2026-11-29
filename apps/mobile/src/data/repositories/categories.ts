import type { DataDependencies, SqlExecutor } from '../database';
import { DEFAULT_CATEGORIES } from '../defaults';
import { DataError } from '../errors';
import { cleanName } from '../sql';
import type { Category, CategoryKind } from '../types';

interface CategoryRow {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  is_default: number;
  sort_order: number;
}

export interface CategoryInput {
  name: string;
  icon: string;
  color: string;
}

const CATEGORY_COLUMNS = 'id, name, kind, icon, color, is_default, sort_order';
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function createCategoriesRepository(executor: SqlExecutor, dependencies: DataDependencies) {
  return { list, getById, create, update, remove, seedDefaults };

  async function list(kind?: CategoryKind): Promise<Category[]> {
    const rows = kind
      ? await executor.all<CategoryRow>(
          `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE deleted_at IS NULL AND kind = ?
           ORDER BY sort_order, name`,
          [kind],
        )
      : await executor.all<CategoryRow>(
          `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE deleted_at IS NULL
           ORDER BY kind, sort_order, name`,
        );
    return rows.map(toCategory);
  }

  async function getById(id: string, includeDeleted = false): Promise<Category | null> {
    const row = await executor.first<CategoryRow>(
      `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE id = ? ${
        includeDeleted ? '' : 'AND deleted_at IS NULL'
      }`,
      [id],
    );
    return row ? toCategory(row) : null;
  }

  async function create(kind: CategoryKind, input: CategoryInput): Promise<Category> {
    if (kind !== 'expense' && kind !== 'income') {
      throw new DataError('VALIDATION', 'Invalid category kind');
    }
    const validated = validateInput(input);
    await assertNameAvailable(kind, validated.name);

    const nextSortOrder = await executor.first<{ next: number }>(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories WHERE kind = ?',
      [kind],
    );
    const id = dependencies.newId();
    const timestamp = dependencies.now();
    const sortOrder = nextSortOrder?.next ?? 0;
    await executor.run(
      `INSERT INTO categories (id, name, kind, icon, color, is_default, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [id, validated.name, kind, validated.icon, validated.color, sortOrder, timestamp, timestamp],
    );
    return { id, kind, ...validated, isDefault: false, sortOrder };
  }

  async function update(id: string, input: CategoryInput): Promise<Category> {
    const existing = await getById(id);
    if (!existing) throw new DataError('NOT_FOUND', 'Category not found');
    const validated = validateInput(input);
    await assertNameAvailable(existing.kind, validated.name, id);
    await executor.run(
      'UPDATE categories SET name = ?, icon = ?, color = ?, updated_at = ? WHERE id = ?',
      [validated.name, validated.icon, validated.color, dependencies.now(), id],
    );
    return { ...existing, ...validated };
  }

  async function remove(id: string): Promise<void> {
    const existing = await getById(id);
    if (!existing) throw new DataError('NOT_FOUND', 'Category not found');
    if (existing.isDefault) {
      throw new DataError('CONFLICT', 'Default categories cannot be deleted');
    }
    const timestamp = dependencies.now();
    await executor.run('UPDATE categories SET deleted_at = ?, updated_at = ? WHERE id = ?', [
      timestamp,
      timestamp,
      id,
    ]);
    await executor.run(
      'UPDATE budgets SET deleted_at = ?, updated_at = ? WHERE category_id = ? AND deleted_at IS NULL',
      [timestamp, timestamp, id],
    );
  }

  async function seedDefaults(): Promise<void> {
    const existing = await executor.first<{ total: number }>(
      'SELECT COUNT(*) AS total FROM categories',
    );
    if ((existing?.total ?? 0) > 0) return;

    const timestamp = dependencies.now();
    const sortOrders: Record<CategoryKind, number> = { expense: 0, income: 0 };
    for (const category of DEFAULT_CATEGORIES) {
      await executor.run(
        `INSERT INTO categories (id, name, kind, icon, color, is_default, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          dependencies.newId(),
          category.name,
          category.kind,
          category.icon,
          category.color,
          sortOrders[category.kind]++,
          timestamp,
          timestamp,
        ],
      );
    }
  }

  async function assertNameAvailable(kind: CategoryKind, name: string, ignoreId?: string) {
    const duplicate = await executor.first<{ id: string }>(
      `SELECT id FROM categories
       WHERE deleted_at IS NULL AND kind = ? AND lower(name) = lower(?) AND id <> ?`,
      [kind, name, ignoreId ?? ''],
    );
    if (duplicate) throw new DataError('CONFLICT', 'A category with this name already exists');
  }
}

function validateInput(input: CategoryInput): CategoryInput {
  const name = cleanName(input.name, 'Category name');
  const icon = input.icon.trim();
  if (icon.length === 0 || icon.length > 16) throw new DataError('VALIDATION', 'Invalid icon');
  if (!COLOR_PATTERN.test(input.color)) throw new DataError('VALIDATION', 'Invalid color');
  return { name, icon, color: input.color };
}

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    icon: row.icon,
    color: row.color,
    isDefault: row.is_default === 1,
    sortOrder: row.sort_order,
  };
}
