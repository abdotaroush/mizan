/**
 * Database facade.
 *
 * `RawDriver` is the only platform-specific piece: `expo-sqlite` on device,
 * `node:sqlite` in tests. Everything above it is plain SQL, so the exact same
 * schema, migrations and queries are exercised by the test suite.
 *
 * All operations are serialized through a single promise queue. This is what
 * makes `BEGIN IMMEDIATE … COMMIT` safe: no other statement can slip into an
 * open transaction (the pitfall called out in the expo-sqlite docs for
 * `withTransactionAsync`).
 */

export type SqlValue = string | number | null;

export interface RunResult {
  changes: number;
}

export interface RawDriver {
  exec(sql: string): Promise<void>;
  run(sql: string, params: readonly SqlValue[]): Promise<RunResult>;
  all<T>(sql: string, params: readonly SqlValue[]): Promise<T[]>;
}

export interface Queryable {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<RunResult>;
  all<T = Record<string, SqlValue>>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  get<T = Record<string, SqlValue>>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
}

export class DbError extends Error {
  constructor(
    message: string,
    public override readonly cause?: unknown,
  ) {
    super(message);
    this.name = "DbError";
  }
}

export class Database implements Queryable {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly raw: RawDriver) {}

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation, operation);
    // Keep the chain alive regardless of failures.
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private static wrap<T>(operation: () => Promise<T>): Promise<T> {
    if (typeof operation !== "function") return Promise.resolve(undefined as T);
    return operation().catch((error: unknown) => {
      throw new DbError(error instanceof Error ? error.message : String(error), error);
    });
  }

  exec(sql: string): Promise<void> {
    return this.enqueue(() => Database.wrap(() => this.raw.exec(sql)));
  }

  run(sql: string, params: readonly SqlValue[] = []): Promise<RunResult> {
    return this.enqueue(() => Database.wrap(() => this.raw.run(sql, params)));
  }

  all<T = Record<string, SqlValue>>(
    sql: string,
    params: readonly SqlValue[] = [],
  ): Promise<T[]> {
    return this.enqueue(() => Database.wrap(() => this.raw.all<T>(sql, params)));
  }

  async get<T = Record<string, SqlValue>>(
    sql: string,
    params: readonly SqlValue[] = [],
  ): Promise<T | null> {
    const rows = await this.all<T>(sql, params);
    return rows.length > 0 ? (rows[0] as T) : null;
  }

  /**
   * Runs `fn` inside a `BEGIN IMMEDIATE` transaction. Every statement issued
   * through `tx` belongs to the transaction; failures roll everything back.
   * Nested transactions are flattened (SQLite has no real nesting) — callers
   * should pass `tx` down instead of opening another one.
   */
  async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.enqueue(async () => {
      await this.raw.exec("BEGIN IMMEDIATE");
      const tx: Queryable = {
        exec: (sql) => Database.wrap(() => this.raw.exec(sql)),
        run: (sql, params = []) => Database.wrap(() => this.raw.run(sql, params)),
        all: <R = Record<string, SqlValue>>(sql: string, params: readonly SqlValue[] = []) =>
          Database.wrap(() => this.raw.all<R>(sql, params)),
        get: async <R = Record<string, SqlValue>>(sql: string, params: readonly SqlValue[] = []) => {
          const rows = await Database.wrap(() => this.raw.all<R>(sql, params));
          return rows.length > 0 ? (rows[0] as R) : null;
        },
      };

      try {
        const value = await fn(tx);
        await this.raw.exec("COMMIT");
        return value;
      } catch (error) {
        try {
          await this.raw.exec("ROLLBACK");
        } catch {
          // A failed rollback must not mask the original error.
        }
        throw error;
      }
    });
  }

  /** Waits for queued work to finish. Used by shutdown and tests. */
  async idle(): Promise<void> {
    await this.queue;
  }
}
