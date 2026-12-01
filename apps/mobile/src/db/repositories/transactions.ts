import { transactionDraftSchema, type TransactionDraft } from "@mizan/shared";
import { newId } from "@/core/random";
import type { Database, Queryable, SqlValue } from "../driver";
import type { Transaction, TransactionListItem, TransactionType } from "../types";

const TX_SELECT = `
SELECT t.id, t.type, t.amount_minor AS amountMinor, t.currency,
       t.account_id AS accountId, t.to_account_id AS toAccountId, t.category_id AS categoryId,
       t.occurred_on AS occurredOn, t.occurred_at AS occurredAt, t.note,
       t.is_pending AS isPending, t.refund_of_id AS refundOfId,
       t.created_at AS createdAt, t.updated_at AS updatedAt, t.deleted_at AS deletedAt,
       t.sync_status AS syncStatus, t.version,
       c.name_ar AS categoryName, c.icon AS categoryIcon, c.color AS categoryColor,
       a.name AS accountName, a2.name AS toAccountName
FROM transactions t
LEFT JOIN categories c ON c.id = t.category_id
JOIN accounts a ON a.id = t.account_id
LEFT JOIN accounts a2 ON a2.id = t.to_account_id
`;

interface TransactionRow {
  id: string;
  type: TransactionType;
  amountMinor: number;
  currency: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  occurredOn: string;
  occurredAt: string;
  note: string | null;
  isPending: number;
  refundOfId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: "local" | "pending" | "synced";
  version: number;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  accountName: string;
  toAccountName: string | null;
}

export function toTransaction(row: TransactionRow): TransactionListItem {
  return {
    id: row.id,
    type: row.type,
    amountMinor: row.amountMinor,
    currency: row.currency,
    accountId: row.accountId,
    toAccountId: row.toAccountId,
    categoryId: row.categoryId,
    occurredOn: row.occurredOn,
    occurredAt: row.occurredAt,
    note: row.note,
    isPending: row.isPending === 1,
    refundOfId: row.refundOfId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
    syncStatus: row.syncStatus,
    version: row.version,
    categoryName: row.categoryName,
    categoryIcon: row.categoryIcon,
    categoryColor: row.categoryColor,
    accountName: row.accountName,
    toAccountName: row.toAccountName,
  };
}

export type TransactionOrder = "date_desc" | "date_asc" | "amount_desc" | "amount_asc";

export interface ListTransactionsOptions {
  search?: string;
  types?: readonly TransactionType[];
  categoryId?: string;
  accountId?: string;
  /** Only rows in this currency (reports are single-currency by design). */
  currency?: string;
  /** Inclusive lower bound on occurred_on (YYYY-MM-DD). */
  from?: string;
  /** Inclusive upper bound on occurred_on (YYYY-MM-DD). */
  to?: string;
  limit?: number;
  offset?: number;
  order?: TransactionOrder;
}

const ORDER_BY: Record<TransactionOrder, string> = {
  date_desc: "t.occurred_on DESC, t.created_at DESC",
  date_asc: "t.occurred_on ASC, t.created_at ASC",
  amount_desc: "t.amount_minor DESC, t.occurred_on DESC",
  amount_asc: "t.amount_minor ASC, t.occurred_on DESC",
};

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export async function listTransactions(
  db: Queryable,
  options: ListTransactionsOptions = {},
): Promise<TransactionListItem[]> {
  const where: string[] = ["t.deleted_at IS NULL"];
  const params: SqlValue[] = [];

  if (options.search && options.search.trim().length > 0) {
    const term = `%${escapeLike(options.search.trim())}%`;
    where.push("(t.note LIKE ? ESCAPE '\\' OR c.name_ar LIKE ? ESCAPE '\\')");
    params.push(term, term);
  }
  if (options.types && options.types.length > 0) {
    where.push(`t.type IN (${options.types.map(() => "?").join(", ")})`);
    params.push(...options.types);
  }
  if (options.categoryId) {
    where.push("t.category_id = ?");
    params.push(options.categoryId);
  }
  if (options.accountId) {
    where.push("(t.account_id = ? OR t.to_account_id = ?)");
    params.push(options.accountId, options.accountId);
  }
  if (options.currency) {
    where.push("t.currency = ?");
    params.push(options.currency);
  }
  if (options.from) {
    where.push("t.occurred_on >= ?");
    params.push(options.from);
  }
  if (options.to) {
    where.push("t.occurred_on <= ?");
    params.push(options.to);
  }

  const limit = Math.min(Math.max(options.limit ?? 100, 1), 1000);
  const offset = Math.max(options.offset ?? 0, 0);
  const order = ORDER_BY[options.order ?? "date_desc"];

  const rows = await db.all<TransactionRow>(
    `${TX_SELECT} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );
  return rows.map(toTransaction);
}

export async function getTransaction(
  db: Queryable,
  id: string,
): Promise<TransactionListItem | null> {
  const row = await db.get<TransactionRow>(
    `${TX_SELECT} WHERE t.id = ? AND t.deleted_at IS NULL`,
    [id],
  );
  return row ? toTransaction(row) : null;
}

/** Validates cross-entity rules the schema alone cannot express. */
async function assertReferences(db: Queryable, draft: TransactionDraft): Promise<void> {
  const account = await db.get<{ currency: string }>(
    "SELECT currency FROM accounts WHERE id = ? AND deleted_at IS NULL",
    [draft.accountId],
  );
  if (!account) throw new Error("الحساب غير موجود");
  if (account.currency !== draft.currency) {
    throw new Error("عملة الحساب لا تطابق عملة المعاملة");
  }

  if (draft.toAccountId) {
    const target = await db.get<{ currency: string }>(
      "SELECT currency FROM accounts WHERE id = ? AND deleted_at IS NULL",
      [draft.toAccountId],
    );
    if (!target) throw new Error("الحساب المستقبِل غير موجود");
    if (target.currency !== draft.currency) {
      throw new Error("لا يمكن التحويل بين عملتين مختلفتين");
    }
  }

  if (draft.categoryId) {
    const category = await db.get<{ kind: string; is_archived: number }>(
      "SELECT kind, is_archived FROM categories WHERE id = ? AND deleted_at IS NULL",
      [draft.categoryId],
    );
    if (!category) throw new Error("التصنيف غير موجود");
    const expectedKind = draft.type === "income" ? "income" : "expense";
    if (category.kind !== expectedKind) {
      throw new Error(
        expectedKind === "income"
          ? "اختر تصنيف دخل لهذه المعاملة"
          : "اختر تصنيف مصروف لهذه المعاملة",
      );
    }
    if (category.is_archived === 1) {
      throw new Error("هذا التصنيف مؤرشف، اختر تصنيفًا آخر");
    }
  }

  if (draft.refundOfId) {
    const original = await db.get<{ type: string }>(
      "SELECT type FROM transactions WHERE id = ? AND deleted_at IS NULL",
      [draft.refundOfId],
    );
    if (!original || original.type !== "expense") {
      throw new Error("يمكن الاسترداد من معاملة مصروف فقط");
    }
  }
}

function occurredAtFor(occurredOn: string, provided?: string): string {
  if (provided) return provided;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  if (occurredOn === today) return now.toISOString();
  return `${occurredOn}T12:00:00.000Z`;
}

export async function createTransaction(
  db: Database,
  input: unknown,
  now: string = new Date().toISOString(),
): Promise<Transaction> {
  const draft = transactionDraftSchema.parse(input);
  const id = newId();

  await db.transaction(async (tx) => {
    await assertReferences(tx, draft);
    await tx.run(
      `INSERT INTO transactions (id, type, amount_minor, currency, account_id, to_account_id,
         category_id, refund_of_id, occurred_on, occurred_at, note, is_pending,
         created_at, updated_at, sync_status, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'pending', 1)`,
      [
        id,
        draft.type,
        draft.amountMinor,
        draft.currency,
        draft.accountId,
        draft.toAccountId ?? null,
        draft.categoryId ?? null,
        draft.refundOfId ?? null,
        draft.occurredOn,
        occurredAtFor(draft.occurredOn, draft.occurredAt),
        draft.note ?? null,
        now,
        now,
      ],
    );
  });

  const created = await getTransaction(db, id);
  if (!created) throw new Error("فشل حفظ المعاملة");
  return created;
}

export async function updateTransaction(
  db: Database,
  id: string,
  patch: Partial<TransactionDraft>,
  now: string = new Date().toISOString(),
): Promise<Transaction> {
  const current = await getTransaction(db, id);
  if (!current) throw new Error("المعاملة غير موجودة");

  const merged = transactionDraftSchema.parse({
    type: patch.type ?? current.type,
    amountMinor: patch.amountMinor ?? current.amountMinor,
    currency: patch.currency ?? current.currency,
    accountId: patch.accountId ?? current.accountId,
    toAccountId: patch.toAccountId ?? current.toAccountId,
    categoryId: patch.categoryId ?? current.categoryId,
    refundOfId: patch.refundOfId ?? current.refundOfId,
    occurredOn: patch.occurredOn ?? current.occurredOn,
    occurredAt: patch.occurredAt ?? current.occurredAt,
    note: patch.note !== undefined ? patch.note : current.note,
  });

  // When only the calendar day changes, its ordering timestamp must move with
  // it; otherwise an edited transaction keeps its old position in the list.
  const occurredAt =
    patch.occurredAt ??
    (patch.occurredOn && patch.occurredOn !== current.occurredOn
      ? occurredAtFor(merged.occurredOn)
      : (merged.occurredAt ?? occurredAtFor(merged.occurredOn)));

  await db.transaction(async (tx) => {
    await assertReferences(tx, merged);
    await tx.run(
      `UPDATE transactions
          SET type = ?, amount_minor = ?, currency = ?, account_id = ?, to_account_id = ?,
              category_id = ?, refund_of_id = ?, occurred_on = ?, occurred_at = ?, note = ?,
              updated_at = ?, version = version + 1, sync_status = 'pending'
        WHERE id = ? AND deleted_at IS NULL`,
      [
        merged.type,
        merged.amountMinor,
        merged.currency,
        merged.accountId,
        merged.toAccountId ?? null,
        merged.categoryId ?? null,
        merged.refundOfId ?? null,
        merged.occurredOn,
        occurredAt,
        merged.note ?? null,
        now,
        id,
      ],
    );
  });

  const updated = await getTransaction(db, id);
  if (!updated) throw new Error("المعاملة غير موجودة");
  return updated;
}

export interface DeletedTransaction {
  id: string;
  deletedAt: string;
}

/**
 * Soft delete: the row is marked with `deleted_at` and a `pending` sync status
 * so it can be propagated to a server later. Reads filter it out.
 */
export async function deleteTransaction(
  db: Database,
  id: string,
  now: string = new Date().toISOString(),
): Promise<DeletedTransaction> {
  const result = await db.run(
    `UPDATE transactions SET deleted_at = ?, updated_at = ?, version = version + 1,
       sync_status = 'pending'
     WHERE id = ? AND deleted_at IS NULL`,
    [now, now, id],
  );
  if (result.changes === 0) throw new Error("المعاملة غير موجودة");
  return { id, deletedAt: now };
}

/** Restores a soft-deleted transaction (used by the undo action). */
export async function restoreTransaction(
  db: Database,
  id: string,
  now: string = new Date().toISOString(),
): Promise<void> {
  const result = await db.run(
    `UPDATE transactions SET deleted_at = NULL, updated_at = ?, version = version + 1,
       sync_status = 'pending'
     WHERE id = ? AND deleted_at IS NOT NULL`,
    [now, id],
  );
  if (result.changes === 0) throw new Error("لا يمكن استعادة المعاملة");
}

export async function countTransactions(
  db: Queryable,
  options: Omit<ListTransactionsOptions, "limit" | "offset" | "order"> = {},
): Promise<number> {
  const where: string[] = ["t.deleted_at IS NULL"];
  const params: SqlValue[] = [];
  if (options.from) {
    where.push("t.occurred_on >= ?");
    params.push(options.from);
  }
  if (options.to) {
    where.push("t.occurred_on <= ?");
    params.push(options.to);
  }
  if (options.currency) {
    where.push("t.currency = ?");
    params.push(options.currency);
  }
  if (options.types?.length) {
    where.push(`t.type IN (${options.types.map(() => "?").join(", ")})`);
    params.push(...options.types);
  }
  const row = await db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM transactions t WHERE ${where.join(" AND ")}`,
    params,
  );
  return row?.count ?? 0;
}
