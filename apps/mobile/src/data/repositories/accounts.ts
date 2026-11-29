import { MAX_TRANSACTION_MINOR, getCurrency } from '@mizan/shared';
import type { DataDependencies, SqlExecutor } from '../database';
import { DataError } from '../errors';
import { cleanName, readMinor } from '../sql';
import type { Account, AccountKind, AccountWithBalance } from '../types';

interface AccountRow {
  id: string;
  name: string;
  kind: AccountKind;
  currency: string;
  opening_balance_minor: number;
  created_at: number;
}

interface AccountBalanceRow extends AccountRow {
  balance_minor: number;
}

export interface AccountInput {
  name: string;
  kind: AccountKind;
  openingBalanceMinor: number;
}

const ACCOUNT_COLUMNS = 'id, name, kind, currency, opening_balance_minor, created_at';
const ACCOUNT_KINDS: AccountKind[] = ['cash', 'bank', 'wallet'];

export function createAccountsRepository(executor: SqlExecutor, dependencies: DataDependencies) {
  return { list, listWithBalances, getById, create, update, remove };

  async function list(): Promise<Account[]> {
    const rows = await executor.all<AccountRow>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE deleted_at IS NULL ORDER BY created_at, id`,
    );
    return rows.map(toAccount);
  }

  async function listWithBalances(): Promise<AccountWithBalance[]> {
    const rows = await executor.all<AccountBalanceRow>(
      `WITH movements AS (
         SELECT account_id AS account_id,
                CASE kind WHEN 'income' THEN amount_minor ELSE -amount_minor END AS delta
         FROM transactions WHERE deleted_at IS NULL
         UNION ALL
         SELECT transfer_account_id AS account_id, amount_minor AS delta
         FROM transactions WHERE deleted_at IS NULL AND kind = 'transfer'
       )
       SELECT a.id, a.name, a.kind, a.currency, a.opening_balance_minor, a.created_at,
              a.opening_balance_minor
                + COALESCE((SELECT SUM(m.delta) FROM movements m WHERE m.account_id = a.id), 0)
                AS balance_minor
       FROM accounts a WHERE a.deleted_at IS NULL ORDER BY a.created_at, a.id`,
    );
    return rows.map((row) => ({ ...toAccount(row), balanceMinor: readMinor(row.balance_minor) }));
  }

  async function getById(id: string): Promise<Account | null> {
    const row = await executor.first<AccountRow>(
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = ? AND deleted_at IS NULL`,
      [id],
    );
    return row ? toAccount(row) : null;
  }

  async function create(input: AccountInput & { currency: string }): Promise<Account> {
    getCurrency(input.currency);
    const validated = validateInput(input);
    const id = dependencies.newId();
    const timestamp = dependencies.now();
    await executor.run(
      `INSERT INTO accounts (id, name, kind, currency, opening_balance_minor, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        validated.name,
        validated.kind,
        input.currency,
        validated.openingBalanceMinor,
        timestamp,
        timestamp,
      ],
    );
    return {
      id,
      name: validated.name,
      kind: validated.kind,
      currency: input.currency,
      openingBalanceMinor: validated.openingBalanceMinor,
      createdAt: timestamp,
    };
  }

  async function update(id: string, input: AccountInput): Promise<Account> {
    const existing = await getById(id);
    if (!existing) throw new DataError('NOT_FOUND', 'Account not found');
    const validated = validateInput(input);
    await executor.run(
      `UPDATE accounts SET name = ?, kind = ?, opening_balance_minor = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [validated.name, validated.kind, validated.openingBalanceMinor, dependencies.now(), id],
    );
    return { ...existing, ...validated };
  }

  async function remove(id: string): Promise<void> {
    const existing = await getById(id);
    if (!existing) throw new DataError('NOT_FOUND', 'Account not found');

    const usage = await executor.first<{ total: number }>(
      `SELECT COUNT(*) AS total FROM transactions
       WHERE deleted_at IS NULL AND (account_id = ? OR transfer_account_id = ?)`,
      [id, id],
    );
    if ((usage?.total ?? 0) > 0) {
      throw new DataError('CONFLICT', 'Account has transactions and cannot be deleted');
    }
    const remaining = await executor.first<{ total: number }>(
      'SELECT COUNT(*) AS total FROM accounts WHERE deleted_at IS NULL',
    );
    if ((remaining?.total ?? 0) <= 1) {
      throw new DataError('CONFLICT', 'The last account cannot be deleted');
    }
    const timestamp = dependencies.now();
    await executor.run('UPDATE accounts SET deleted_at = ?, updated_at = ? WHERE id = ?', [
      timestamp,
      timestamp,
      id,
    ]);
  }
}

function validateInput(input: AccountInput): AccountInput {
  const name = cleanName(input.name, 'Account name');
  if (!ACCOUNT_KINDS.includes(input.kind))
    throw new DataError('VALIDATION', 'Invalid account kind');
  const opening = input.openingBalanceMinor;
  if (!Number.isSafeInteger(opening) || Math.abs(opening) > MAX_TRANSACTION_MINOR) {
    throw new DataError('VALIDATION', 'Opening balance is out of range');
  }
  return { name, kind: input.kind, openingBalanceMinor: opening };
}

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    currency: row.currency,
    openingBalanceMinor: readMinor(row.opening_balance_minor),
    createdAt: row.created_at,
  };
}
