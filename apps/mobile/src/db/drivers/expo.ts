import * as SQLite from "expo-sqlite";
import type { RawDriver, RunResult, SqlValue } from "../driver";

/**
 * On-device driver. Connection-level pragmas are applied once, at open time:
 *  - WAL for concurrent reads and crash resilience
 *  - foreign_keys ON (SQLite defaults to OFF!)
 *  - busy_timeout so a long-running read cannot fail a write
 */
export async function openExpoDriver(name = "mizan.db"): Promise<RawDriver> {
  const db = await SQLite.openDatabaseAsync(name);

  await db.execAsync("PRAGMA journal_mode = WAL");
  await db.execAsync("PRAGMA foreign_keys = ON");
  await db.execAsync("PRAGMA busy_timeout = 5000");
  await db.execAsync("PRAGMA synchronous = NORMAL");

  return {
    exec: (sql: string) => db.execAsync(sql),
    run: async (sql: string, params: readonly SqlValue[]): Promise<RunResult> => {
      const result = await db.runAsync(sql, params as SQLite.SQLiteBindValue[]);
      return { changes: result.changes };
    },
    all: <T>(sql: string, params: readonly SqlValue[]): Promise<T[]> =>
      db.getAllAsync<T>(sql, params as SQLite.SQLiteBindValue[]),
  };
}

export async function deleteDatabaseFile(name = "mizan.db"): Promise<void> {
  await SQLite.deleteDatabaseAsync(name);
}
