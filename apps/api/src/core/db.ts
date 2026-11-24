import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { getEnv } from "../config/env.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DbRow = Record<string, any>;

export interface DbClient {
  query<T extends DbRow = DbRow>(sql: string, params?: readonly unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

class PGliteClient implements DbClient {
  constructor(private readonly db: PGlite) {}
  async query<T extends DbRow = DbRow>(sql: string, params: readonly unknown[] = []) {
    const res = await this.db.query<T>(sql, params as any[]);
    return { rows: res.rows as T[] };
  }
  async exec(sql: string): Promise<void> {
    await this.db.exec(sql);
  }
  async close(): Promise<void> {
    await this.db.close();
  }
}

class PgClient implements DbClient {
  constructor(private readonly pool: pg.Pool) {}
  async query<T extends DbRow = DbRow>(sql: string, params: readonly unknown[] = []) {
    const res = await this.pool.query(sql, params as any[]);
    return { rows: res.rows as T[] };
  }
  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }
  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function createDb(databaseUrl?: string): Promise<DbClient> {
  const url = databaseUrl ?? getEnv().DATABASE_URL;
  if (url) {
    const pool = new pg.Pool({ connectionString: url });
    return new PgClient(pool);
  }
  const db = new PGlite();
  return new PGliteClient(db);
}

export const CORE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user ON refresh_sessions(user_id);
`;
