import { DatabaseSync } from "node:sqlite";
import type { RawDriver, RunResult, SqlValue } from "../driver";

/**
 * Test-only driver backed by Node's built-in SQLite (Node >= 22.5).
 * It speaks the same SQL dialect as expo-sqlite, so migrations and queries are
 * verified against a real SQLite engine rather than a mock.
 *
 * Never imported by the app bundle — tests only.
 */
export async function openNodeDriver(location = ":memory:"): Promise<RawDriver> {
  const db = new DatabaseSync(location);
  db.exec("PRAGMA foreign_keys = ON");

  return {
    exec: async (sql: string) => {
      db.exec(sql);
    },
    run: async (sql: string, params: readonly SqlValue[]): Promise<RunResult> => {
      const statement = db.prepare(sql);
      const result = statement.run(...(params as SqlValue[]));
      return { changes: Number(result.changes ?? 0) };
    },
    all: async <T>(sql: string, params: readonly SqlValue[]): Promise<T[]> => {
      const statement = db.prepare(sql);
      return statement.all(...(params as SqlValue[])) as T[];
    },
  };
}
