/**
 * Time-ordered UUID v7 identifiers.
 *
 * Why UUIDv7: ids can be generated offline without coordination, sort
 * chronologically (good for pagination and index locality) and are stable
 * enough to become the primary key of a future sync protocol.
 *
 * The byte source is injected so the generator is deterministic in tests and
 * uses a CSPRNG on device (expo-crypto).
 */
export type RandomBytes = (size: number) => Uint8Array;

function hex(byte: number): string {
  return byte.toString(16).padStart(2, "0");
}

export function uuidv7(random: RandomBytes, timestampMs: number = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs < 0) {
    throw new Error(`Invalid timestamp for uuidv7: ${timestampMs}`);
  }

  const bytes = random(16);
  if (bytes.length !== 16) {
    throw new Error("Random source must return 16 bytes");
  }

  // 48-bit big-endian timestamp in bytes 0..5
  let remaining = Math.floor(timestampMs);
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = remaining % 256;
    remaining = Math.floor(remaining / 256);
  }

  // Version 7
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  // Variant RFC 4122 (10xxxxxx)
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const parts: string[] = [];
  for (const byte of bytes) parts.push(hex(byte));
  const value = parts.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20, 32)}`;
}

/** Extracts the millisecond timestamp encoded in a UUIDv7 string. */
export function uuidv7Timestamp(id: string): number | null {
  const compact = id.replace(/-/g, "");
  if (compact.length !== 32 || !/^[0-9a-f]{32}$/i.test(compact)) return null;
  return Number.parseInt(compact.slice(0, 12), 16);
}

export function isUuidV7(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
