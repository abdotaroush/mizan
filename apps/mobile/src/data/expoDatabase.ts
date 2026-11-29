import { openDatabaseAsync } from 'expo-sqlite';
import type { SQLiteBindParams } from 'expo-sqlite';
import type { Database, SqlExecutor, SqlValue } from './database';

interface ExpoExecutor {
  runAsync(sql: string, params: SQLiteBindParams): Promise<unknown>;
  getAllAsync<Row>(sql: string, params: SQLiteBindParams): Promise<Row[]>;
  getFirstAsync<Row>(sql: string, params: SQLiteBindParams): Promise<Row | null>;
}

export async function openExpoDatabase(name = 'mizan.db'): Promise<Database> {
  const expoDatabase = await openDatabaseAsync(name);
  await expoDatabase.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  return {
    ...wrapExecutor(expoDatabase),
    async transaction<Result>(work: (executor: SqlExecutor) => Promise<Result>) {
      let outcome: { value: Result } | undefined;
      await expoDatabase.withExclusiveTransactionAsync(async (transaction) => {
        outcome = { value: await work(wrapExecutor(transaction)) };
      });
      return (outcome as { value: Result }).value;
    },
  };
}

function wrapExecutor(executor: ExpoExecutor): SqlExecutor {
  return {
    async run(sql, params = []) {
      await executor.runAsync(sql, params as SQLiteBindParams);
    },
    all<Row>(sql: string, params: SqlValue[] = []) {
      return executor.getAllAsync<Row>(sql, params as SQLiteBindParams);
    },
    first<Row>(sql: string, params: SqlValue[] = []) {
      return executor.getFirstAsync<Row>(sql, params as SQLiteBindParams);
    },
  };
}
