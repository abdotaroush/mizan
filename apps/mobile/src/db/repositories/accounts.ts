import { accountInputSchema, type AccountInput } from "@mizan/shared";
import { newId } from "@/core/random";
import type { Database, Queryable } from "../driver";
import type { Account, AccountKind, AccountWithBalance } from "../types";

interface AccountRow {
  id: string;
  name: string;
  type: AccountKind;
  currency: string;
  openingBalanceMinor: number;
  color: string | null;
  icon: string | null;
  isDefault: number;
  isArchived: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  balanceMinor?: number;
  transactionCount?: number;
}

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    openingBalanceMinor: row.openingBalanceMinor,
    color: row.color,
    icon: row.icon,
    isDefault: row.isDefault === 1,
    isArchived: row.isArchived === 1,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Account balance = opening balance
 *                 + income + refunds - expenses (as the source account)
 *                 + transfers in - transfers out
 * Transfers are a single row with two accounts, so net worth never changes
 * when money moves between wallets.
 */
const BALANCE_EXPRESSION = `
  a.opening_balance_minor
  + COALESCE((
      SELECT SUM(CASE t.type
                   WHEN 'income' THEN t.amount_minor
                   WHEN 'expense' THEN -t.amount_minor
                   WHEN 'refund' THEN t.amount_minor
                   ELSE 0 END)
      FROM transactions t
      WHERE t.account_id = a.id AND t.deleted_at IS NULL
    ), 0)
  + COALESCE((
      SELECT SUM(t.amount_minor) FROM transactions t
      WHERE t.to_account_id = a.id AND t.type = 'transfer' AND t.deleted_at IS NULL
    ), 0)
  - COALESCE((
      SELECT SUM(t.amount_minor) FROM transactions t
      WHERE t.account_id = a.id AND t.type = 'transfer' AND t.deleted_at IS NULL
    ), 0)
`;

export async function listAccounts(
  db: Queryable,
  options: { includeArchived?: boolean } = {},
): Promise<AccountWithBalance[]> {
  const where = ["a.deleted_at IS NULL"];
  if (!options.includeArchived) where.push("a.is_archived = 0");

  const rows = await db.all<AccountRow>(
    `SELECT a.id, a.name, a.type, a.currency, a.opening_balance_minor AS openingBalanceMinor,
            a.color, a.icon, a.is_default AS isDefault, a.is_archived AS isArchived,
            a.sort_order AS sortOrder, a.created_at AS createdAt, a.updated_at AS updatedAt,
            (${BALANCE_EXPRESSION}) AS balanceMinor,
            (SELECT COUNT(*) FROM transactions t
              WHERE t.deleted_at IS NULL
                AND (t.account_id = a.id OR t.to_account_id = a.id)) AS transactionCount
     FROM accounts a
     WHERE ${where.join(" AND ")}
     ORDER BY a.is_default DESC, a.sort_order, a.created_at`,
  );

  return rows.map((row) => ({
    ...toAccount(row),
    balanceMinor: row.balanceMinor ?? 0,
    transactionCount: row.transactionCount ?? 0,
  }));
}

export async function getAccount(db: Queryable, id: string): Promise<Account | null> {
  const row = await db.get<AccountRow>(
    `SELECT id, name, type, currency, opening_balance_minor AS openingBalanceMinor,
            color, icon, is_default AS isDefault, is_archived AS isArchived,
            sort_order AS sortOrder, created_at AS createdAt, updated_at AS updatedAt
     FROM accounts WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  return row ? toAccount(row) : null;
}

export async function getDefaultAccount(db: Queryable): Promise<Account | null> {
  const row = await db.get<AccountRow>(
    `SELECT id, name, type, currency, opening_balance_minor AS openingBalanceMinor,
            color, icon, is_default AS isDefault, is_archived AS isArchived,
            sort_order AS sortOrder, created_at AS createdAt, updated_at AS updatedAt
     FROM accounts
     WHERE deleted_at IS NULL AND is_archived = 0
     ORDER BY is_default DESC, sort_order, created_at LIMIT 1`,
  );
  return row ? toAccount(row) : null;
}

export async function createAccount(
  db: Database,
  input: AccountInput,
  now: string = new Date().toISOString(),
): Promise<Account> {
  const value = accountInputSchema.parse(input);
  const id = newId();

  await db.transaction(async (tx) => {
    const count = await tx.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM accounts WHERE deleted_at IS NULL",
    );
    const isFirst = (count?.count ?? 0) === 0;
    await tx.run(
      `INSERT INTO accounts (id, name, type, currency, opening_balance_minor, color, icon,
         is_default, is_archived, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        id,
        value.name,
        value.type,
        value.currency,
        value.openingBalanceMinor,
        value.color ?? null,
        value.icon ?? null,
        isFirst ? 1 : 0,
        isFirst ? 0 : 10,
        now,
        now,
      ],
    );
  });

  const created = await getAccount(db, id);
  if (!created) throw new Error("Account insert failed");
  return created;
}

export interface AccountPatch {
  name?: string;
  type?: AccountKind;
  openingBalanceMinor?: number;
  color?: string | null;
  icon?: string | null;
  isArchived?: boolean;
}

export async function updateAccount(
  db: Database,
  id: string,
  patch: AccountPatch,
  now: string = new Date().toISOString(),
): Promise<Account> {
  const current = await getAccount(db, id);
  if (!current) throw new Error("الحساب غير موجود");

  if (patch.isArchived === true) {
    const others = await db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM accounts
       WHERE deleted_at IS NULL AND is_archived = 0 AND id <> ?`,
      [id],
    );
    if ((others?.count ?? 0) === 0) {
      throw new Error("لا يمكن أرشفة الحساب الوحيد");
    }
  }

  const next = { ...current, ...patch };
  const value = accountInputSchema.parse({
    name: next.name,
    type: next.type,
    currency: current.currency,
    openingBalanceMinor: next.openingBalanceMinor,
    color: next.color ?? undefined,
    icon: next.icon ?? undefined,
  });

  await db.run(
    `UPDATE accounts SET name = ?, type = ?, opening_balance_minor = ?, color = ?, icon = ?,
       is_archived = ?, updated_at = ?, version = version + 1, sync_status = 'pending'
     WHERE id = ? AND deleted_at IS NULL`,
    [
      value.name,
      value.type,
      value.openingBalanceMinor,
      value.color ?? null,
      value.icon ?? null,
      patch.isArchived === undefined ? (current.isArchived ? 1 : 0) : patch.isArchived ? 1 : 0,
      now,
      id,
    ],
  );

  const updated = await getAccount(db, id);
  if (!updated) throw new Error("الحساب غير موجود");
  return updated;
}

export async function setDefaultAccount(
  db: Database,
  id: string,
  now: string = new Date().toISOString(),
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.run("UPDATE accounts SET is_default = 0 WHERE deleted_at IS NULL AND is_default = 1");
    await tx.run(
      "UPDATE accounts SET is_default = 1, updated_at = ?, version = version + 1 WHERE id = ?",
      [now, id],
    );
  });
}
