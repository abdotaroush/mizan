import { assertTransactionAmount, isValidLocalDate } from '@mizan/shared';
import type { DataDependencies, SqlExecutor, SqlValue } from '../database';
import { DataError } from '../errors';
import { escapeLike, readMinor } from '../sql';
import type {
  NewTransaction,
  Transaction,
  TransactionFilter,
  TransactionKind,
  TransactionListItem,
} from '../types';

interface TransactionRow {
  id: string;
  kind: TransactionKind;
  amount_minor: number;
  account_id: string;
  transfer_account_id: string | null;
  category_id: string | null;
  occurred_on: string;
  note: string | null;
  created_at: number;
  updated_at: number;
  currency: string;
  account_name: string;
  transfer_account_name: string | null;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
}

interface ValidatedTransaction {
  kind: TransactionKind;
  amountMinor: number;
  accountId: string;
  transferAccountId: string | null;
  categoryId: string | null;
  occurredOn: string;
  note: string | null;
}

const KINDS: TransactionKind[] = ['income', 'expense', 'transfer'];
const MAX_NOTE_LENGTH = 500;
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

const SORT_CLAUSES = {
  newest: 't.occurred_on DESC, t.created_at DESC, t.id DESC',
  oldest: 't.occurred_on ASC, t.created_at ASC, t.id ASC',
  highest: 't.amount_minor DESC, t.occurred_on DESC, t.id DESC',
  lowest: 't.amount_minor ASC, t.occurred_on DESC, t.id DESC',
};

const SELECT_LIST_ITEM = `
  SELECT t.id, t.kind, t.amount_minor, t.account_id, t.transfer_account_id, t.category_id,
         t.occurred_on, t.note, t.created_at, t.updated_at,
         a.currency AS currency, a.name AS account_name, ta.name AS transfer_account_name,
         c.name AS category_name, c.icon AS category_icon, c.color AS category_color
  FROM transactions t
  JOIN accounts a ON a.id = t.account_id
  LEFT JOIN accounts ta ON ta.id = t.transfer_account_id
  LEFT JOIN categories c ON c.id = t.category_id`;

export function createTransactionsRepository(
  executor: SqlExecutor,
  dependencies: DataDependencies,
) {
  return { create, update, remove, getById, list, countActive };

  async function create(input: NewTransaction): Promise<Transaction> {
    const validated = await validate(input, null);
    const id = dependencies.newId();
    const timestamp = dependencies.now();
    await executor.run(
      `INSERT INTO transactions
         (id, kind, amount_minor, account_id, transfer_account_id, category_id, occurred_on, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        validated.kind,
        validated.amountMinor,
        validated.accountId,
        validated.transferAccountId,
        validated.categoryId,
        validated.occurredOn,
        validated.note,
        timestamp,
        timestamp,
      ],
    );
    return { id, ...validated, createdAt: timestamp, updatedAt: timestamp };
  }

  async function update(id: string, input: NewTransaction): Promise<Transaction> {
    const existing = await getById(id);
    if (!existing) throw new DataError('NOT_FOUND', 'Transaction not found');
    const validated = await validate(input, existing);
    const timestamp = dependencies.now();
    await executor.run(
      `UPDATE transactions
       SET kind = ?, amount_minor = ?, account_id = ?, transfer_account_id = ?, category_id = ?,
           occurred_on = ?, note = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        validated.kind,
        validated.amountMinor,
        validated.accountId,
        validated.transferAccountId,
        validated.categoryId,
        validated.occurredOn,
        validated.note,
        timestamp,
        id,
      ],
    );
    return { id, ...validated, createdAt: existing.createdAt, updatedAt: timestamp };
  }

  async function remove(id: string): Promise<void> {
    const existing = await getById(id);
    if (!existing) throw new DataError('NOT_FOUND', 'Transaction not found');
    const timestamp = dependencies.now();
    await executor.run('UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ?', [
      timestamp,
      timestamp,
      id,
    ]);
  }

  async function getById(id: string): Promise<TransactionListItem | null> {
    const row = await executor.first<TransactionRow>(
      `${SELECT_LIST_ITEM} WHERE t.id = ? AND t.deleted_at IS NULL`,
      [id],
    );
    return row ? toListItem(row) : null;
  }

  async function list(filter: TransactionFilter = {}): Promise<TransactionListItem[]> {
    const conditions = ['t.deleted_at IS NULL'];
    const params: SqlValue[] = [];

    if (filter.kind) {
      conditions.push('t.kind = ?');
      params.push(filter.kind);
    }
    if (filter.categoryId) {
      conditions.push('t.category_id = ?');
      params.push(filter.categoryId);
    }
    if (filter.accountId) {
      conditions.push('(t.account_id = ? OR t.transfer_account_id = ?)');
      params.push(filter.accountId, filter.accountId);
    }
    if (filter.currency) {
      conditions.push('a.currency = ?');
      params.push(filter.currency);
    }
    if (filter.fromDate) {
      conditions.push('t.occurred_on >= ?');
      params.push(filter.fromDate);
    }
    if (filter.toDateExclusive) {
      conditions.push('t.occurred_on < ?');
      params.push(filter.toDateExclusive);
    }
    const searchText = filter.search?.trim();
    if (searchText) {
      const pattern = `%${escapeLike(searchText)}%`;
      conditions.push("(t.note LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const limit = Math.min(Math.max(Math.trunc(filter.limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT);
    const offset = Math.max(Math.trunc(filter.offset ?? 0), 0);
    const orderBy = SORT_CLAUSES[filter.sort ?? 'newest'];

    const rows = await executor.all<TransactionRow>(
      `${SELECT_LIST_ITEM} WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );
    return rows.map(toListItem);
  }

  async function countActive(): Promise<number> {
    const row = await executor.first<{ total: number }>(
      'SELECT COUNT(*) AS total FROM transactions WHERE deleted_at IS NULL',
    );
    return row?.total ?? 0;
  }

  async function validate(
    input: NewTransaction,
    existing: TransactionListItem | null,
  ): Promise<ValidatedTransaction> {
    if (!KINDS.includes(input.kind)) throw new DataError('VALIDATION', 'Invalid transaction kind');
    assertTransactionAmount(input.amountMinor);
    if (!isValidLocalDate(input.occurredOn)) throw new DataError('VALIDATION', 'Invalid date');

    const note = input.note?.trim() ? input.note.trim() : null;
    if (note && note.length > MAX_NOTE_LENGTH) {
      throw new DataError('VALIDATION', `Note is longer than ${MAX_NOTE_LENGTH} characters`);
    }

    const account = await findAccount(input.accountId);
    if (!account) throw new DataError('NOT_FOUND', 'Account not found');

    if (input.kind === 'transfer') {
      const targetId = input.transferAccountId ?? null;
      if (!targetId) throw new DataError('VALIDATION', 'Transfer needs a destination account');
      if (targetId === input.accountId) {
        throw new DataError('VALIDATION', 'Transfer accounts must be different');
      }
      const target = await findAccount(targetId);
      if (!target) throw new DataError('NOT_FOUND', 'Destination account not found');
      if (target.currency !== account.currency) {
        throw new DataError('VALIDATION', 'Transfers must stay within one currency');
      }
      if (input.categoryId) throw new DataError('VALIDATION', 'Transfers have no category');
      return {
        kind: 'transfer',
        amountMinor: input.amountMinor,
        accountId: input.accountId,
        transferAccountId: targetId,
        categoryId: null,
        occurredOn: input.occurredOn,
        note,
      };
    }

    if (input.transferAccountId) {
      throw new DataError('VALIDATION', 'Only transfers have a destination account');
    }
    if (!input.categoryId) throw new DataError('VALIDATION', 'A category is required');
    const category = await executor.first<{ kind: string; deleted_at: number | null }>(
      'SELECT kind, deleted_at FROM categories WHERE id = ?',
      [input.categoryId],
    );
    if (!category) throw new DataError('NOT_FOUND', 'Category not found');
    const keepsDeletedCategory = existing?.categoryId === input.categoryId;
    if (category.deleted_at !== null && !keepsDeletedCategory) {
      throw new DataError('NOT_FOUND', 'Category not found');
    }
    if (category.kind !== input.kind) {
      throw new DataError('VALIDATION', 'Category type does not match the transaction type');
    }
    return {
      kind: input.kind,
      amountMinor: input.amountMinor,
      accountId: input.accountId,
      transferAccountId: null,
      categoryId: input.categoryId,
      occurredOn: input.occurredOn,
      note,
    };
  }

  async function findAccount(accountId: string) {
    return executor.first<{ id: string; currency: string }>(
      'SELECT id, currency FROM accounts WHERE id = ? AND deleted_at IS NULL',
      [accountId],
    );
  }
}

function toListItem(row: TransactionRow): TransactionListItem {
  return {
    id: row.id,
    kind: row.kind,
    amountMinor: readMinor(row.amount_minor),
    accountId: row.account_id,
    transferAccountId: row.transfer_account_id,
    categoryId: row.category_id,
    occurredOn: row.occurred_on,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    currency: row.currency,
    accountName: row.account_name,
    transferAccountName: row.transfer_account_name,
    categoryName: row.category_name,
    categoryIcon: row.category_icon,
    categoryColor: row.category_color,
  };
}
