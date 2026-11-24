import * as Crypto from "expo-crypto";
import { uuidv7, type RandomBytes } from "./id";

/**
 * Random byte source. Injectable so tests can be deterministic, while device
 * builds use expo-crypto's CSPRNG.
 */
let provider: RandomBytes | null = null;

export function setRandomProvider(next: RandomBytes | null): void {
  provider = next;
}

export const expoCryptoProvider: RandomBytes = (size) => Crypto.getRandomBytes(size);

export function getRandomProvider(): RandomBytes {
  if (!provider) {
    // Lazy fallback: expo-crypto is unavailable in the Node test runtime, but
    // tests always inject their own provider before writing data.
    try {
      return expoCryptoProvider;
    } catch {
      throw new Error("No random provider configured");
    }
  }
  return provider;
}

export function newId(): string {
  return uuidv7(getRandomProvider());
}

export function nowIso(): string {
  return new Date().toISOString();
}
