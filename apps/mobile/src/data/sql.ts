import { DataError } from './errors';

export function readMinor(value: unknown): number {
  const numeric = typeof value === 'bigint' ? Number(value) : value;
  if (typeof numeric !== 'number' || !Number.isSafeInteger(numeric)) {
    throw new DataError('VALIDATION', 'Stored amount is not a safe integer');
  }
  return numeric;
}

export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export function cleanName(rawName: string, label: string): string {
  const name = rawName.trim();
  if (name.length === 0 || name.length > 40) {
    throw new DataError('VALIDATION', `${label} must be 1-40 characters`);
  }
  return name;
}
