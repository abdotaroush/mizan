import type { DbClient } from "../../core/db.js";

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string | null;
  email_verified: boolean;
  created_at: string | Date;
}

export interface RefreshSessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string | Date;
  revoked_at: string | Date | null;
}

export async function findUserByEmail(db: DbClient, email: string): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>("SELECT * FROM users WHERE email = $1 LIMIT 1", [email]);
  return rows[0] ?? null;
}

export async function findUserById(db: DbClient, id: string): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
  return rows[0] ?? null;
}

export async function insertUser(db: DbClient, row: { id: string; email: string; passwordHash: string; displayName: string | null }): Promise<void> {
  await db.query(
    `INSERT INTO users (id, email, password_hash, display_name) VALUES ($1, $2, $3, $4)`,
    [row.id, row.email, row.passwordHash, row.displayName],
  );
}

export async function insertRefreshSession(db: DbClient, row: { id: string; userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
  await db.query(
    `INSERT INTO refresh_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
    [row.id, row.userId, row.tokenHash, row.expiresAt.toISOString()],
  );
}

export async function findRefreshSessionByHash(db: DbClient, tokenHash: string): Promise<RefreshSessionRow | null> {
  const { rows } = await db.query<RefreshSessionRow>(
    "SELECT * FROM refresh_sessions WHERE token_hash = $1 LIMIT 1",
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function revokeRefreshSession(db: DbClient, id: string): Promise<void> {
  await db.query("UPDATE refresh_sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL", [id]);
}

export async function revokeUserRefreshSessions(db: DbClient, userId: string): Promise<void> {
  await db.query("UPDATE refresh_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL", [userId]);
}
