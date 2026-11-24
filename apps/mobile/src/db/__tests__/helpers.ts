import { Database } from "../driver";
import { openNodeDriver } from "../drivers/node";
import { runMigrations } from "../migrate";
import { seedIfNeeded } from "../seed";
import { setRandomProvider } from "@/core/random";

/**
 * Deterministic byte source so ids and timestamps are reproducible in tests.
 * xorshift32 — not cryptographic, test-only.
 */
let seedState = 0x9e3779b9;

export function resetRandom(seed = 0x9e3779b9): void {
  seedState = seed >>> 0;
}

function nextByte(): number {
  seedState ^= seedState << 13;
  seedState >>>= 0;
  seedState ^= seedState >>> 17;
  seedState ^= seedState << 5;
  seedState >>>= 0;
  return seedState & 0xff;
}

export const deterministicBytes = (size: number): Uint8Array => {
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) out[i] = nextByte();
  return out;
};

setRandomProvider(deterministicBytes);

export interface TestDb {
  db: Database;
  close: () => Promise<void>;
}

export async function createTestDb(options: { seed?: boolean } = {}): Promise<TestDb> {
  resetRandom();
  const driver = await openNodeDriver();
  const db = new Database(driver);
  await db.exec("PRAGMA foreign_keys = ON");
  await runMigrations(db);
  if (options.seed !== false) await seedIfNeeded(db);
  return {
    db,
    close: async () => {
      await db.idle();
    },
  };
}

export const ACC = "acc_default";
