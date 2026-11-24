import { DbError, type Database } from "./driver";
import { LATEST_SCHEMA_VERSION, MIGRATIONS, type Migration } from "./migrations";

export interface MigrationResult {
  from: number;
  to: number;
  applied: string[];
}

/**
 * Applies pending migrations and verifies referential integrity afterwards.
 *
 * Foreign keys are disabled for the duration of the migration batch (SQLite
 * forbids schema changes that would violate them) and re-enabled afterwards,
 * followed by a `foreign_key_check` that fails loudly instead of leaving a
 * silently broken database on the device.
 */
export async function runMigrations(
  db: Database,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<MigrationResult> {
  const versionRow = await db.get<{ user_version: number }>("PRAGMA user_version");
  const current = Number(versionRow?.user_version ?? 0);

  if (current > LATEST_SCHEMA_VERSION) {
    throw new DbError(
      `Database schema v${current} is newer than this build (v${LATEST_SCHEMA_VERSION}). Refusing to downgrade.`,
    );
  }

  const pending = [...migrations]
    .filter((migration) => migration.version > current)
    .sort((a, b) => a.version - b.version);

  if (pending.length === 0) {
    return { from: current, to: current, applied: [] };
  }

  await db.exec("PRAGMA foreign_keys = OFF");
  try {
    for (const migration of pending) {
      if (!Number.isInteger(migration.version) || migration.version <= 0) {
        throw new DbError(`Invalid migration version: ${migration.version}`);
      }
      await db.transaction(async (tx) => {
        await tx.exec(migration.up);
        await tx.exec(`PRAGMA user_version = ${migration.version}`);
      });
    }
  } finally {
    await db.exec("PRAGMA foreign_keys = ON");
  }

  const violations = await db.all<Record<string, unknown>>("PRAGMA foreign_key_check");
  if (violations.length > 0) {
    throw new DbError(
      `Foreign key violations after migration: ${JSON.stringify(violations.slice(0, 5))}`,
    );
  }

  const after = await db.get<{ user_version: number }>("PRAGMA user_version");
  return {
    from: current,
    to: Number(after?.user_version ?? 0),
    applied: pending.map((migration) => migration.name),
  };
}
