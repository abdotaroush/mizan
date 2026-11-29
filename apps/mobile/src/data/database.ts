export type SqlValue = string | number | null;

export interface SqlExecutor {
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>;
  first<Row>(sql: string, params?: SqlValue[]): Promise<Row | null>;
}

export interface Database extends SqlExecutor {
  transaction<Result>(work: (executor: SqlExecutor) => Promise<Result>): Promise<Result>;
}

export interface DataDependencies {
  newId: () => string;
  now: () => number;
  today: () => string;
}
