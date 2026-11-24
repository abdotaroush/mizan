import { Database, type RawDriver } from "./driver";
import { openExpoDriver } from "./drivers/expo";
import { runMigrations, type MigrationResult } from "./migrate";
import { seedIfNeeded } from "./seed";

let current: Database | null = null;

export interface InitOptions {
  driver?: RawDriver;
  databaseName?: string;
  seed?: boolean;
}

/**
 * Opens (or creates) the local database, then migrates and seeds it.
 * Safe to call multiple times — the same instance is returned.
 */
export async function initDatabase(options: InitOptions = {}): Promise<{
  db: Database;
  migrations: MigrationResult;
  seeded: boolean;
}> {
  if (current) {
    return { db: current, migrations: { from: 0, to: 0, applied: [] }, seeded: false };
  }

  const driver = options.driver ?? (await openExpoDriver(options.databaseName));
  const db = new Database(driver);
  const migrations = await runMigrations(db);
  const seeded = options.seed === false ? false : await seedIfNeeded(db);

  current = db;
  return { db, migrations, seeded };
}

export function getDb(): Database {
  if (!current) {
    throw new Error("Database accessed before initDatabase() completed");
  }
  return current;
}

export function hasDatabase(): boolean {
  return current !== null;
}

/** Test hook / hot-reload helper. */
export function setDatabase(db: Database | null): void {
  current = db;
}
