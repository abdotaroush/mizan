/**
 * Money primitives for Mizan.
 *
 * RULE (non-negotiable): monetary values are stored and handled as INTEGER
 * minor units (e.g. 1250 with exponent 3 === 1.250 LYD). Never use floating
 * point for storing, summing or comparing money.
 *
 * JS numbers are exact integers up to 2^53-1 (9_007_199_254_740_991).
 * We cap a single amount at 1e15 minor units (= 1 trillion LYD), which keeps
 * every intermediate sum used by the app far below the safe-integer bound.
 */

export const MAX_AMOUNT_MINOR = 1_000_000_000_000_000; // 1e15

/** Maximum number of integer digits accepted from user input. */
export const MAX_AMOUNT_DIGITS = 12;

export interface Money {
  readonly minor: number;
  readonly currency: string;
}

const ARABIC_DIGITS = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_DIGITS = /[\u06F0-\u06F9]/g;
const INVISIBLE = /[\u200e\u200f\u061c\u00a0\u202a-\u202e\s]/g;

/** Converts Arabic-Indic (٠-٩) and extended Arabic-Indic (۰-۹) digits to ASCII. */
export function toLatinDigits(input: string): string {
  return input
    .replace(ARABIC_DIGITS, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_DIGITS, (c) => String(c.charCodeAt(0) - 0x06f0));
}

/**
 * Parses user input into integer minor units.
 *
 * Accepts:
 *  - Arabic-Indic digits and the Arabic decimal separator "٫"
 *  - grouping separators ("1,250.500")
 *  - leading/trailing whitespace and bidi control marks
 *
 * Rejects (returns null):
 *  - empty strings, non-numeric input, negative values, zero
 *  - more fractional digits than the currency exponent (no silent rounding)
 *  - values above MAX_AMOUNT_MINOR
 */
export function parseAmountToMinor(
  raw: string,
  exponent: number,
  options: { allowZero?: boolean } = {},
): number | null {
  if (typeof raw !== "string") return null;
  if (!Number.isInteger(exponent) || exponent < 0 || exponent > 4) return null;

  let value = toLatinDigits(raw).replace(INVISIBLE, "");
  if (!value) return null;

  // Arabic decimal separator / Arabic thousands separator
  value = value.replace(/[\u066b]/g, ".").replace(/[\u060c]/g, ",");
  // Strip grouping separators. In RTL financial input these are decorative.
  value = value.replace(/,/g, "");

  const pattern = new RegExp(`^\\d{0,${MAX_AMOUNT_DIGITS}}(\\.\\d{0,${exponent}})?$`);
  if (!pattern.test(value)) return null;
  if (!/\d/.test(value)) return null;

  const [intPartRaw = "", fracPartRaw = ""] = value.split(".");
  const intPart = intPartRaw === "" ? "0" : intPartRaw;
  const fracPart = fracPartRaw.padEnd(exponent, "0");

  const digits = `${intPart}${fracPart}`.replace(/^0+(?=\d)/, "");
  const minor = Number(digits);
  if (!Number.isSafeInteger(minor)) return null;
  if (minor > MAX_AMOUNT_MINOR) return null;
  if (minor === 0 && !options.allowZero) return null;

  return minor;
}

/**
 * Renders minor units as a plain decimal string using ASCII digits.
 * 1250 with exponent 3 -> "1.250"
 */
export function toMajorString(minor: number, exponent: number): string {
  assertSafeMinor(minor);
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const padded = String(abs).padStart(exponent + 1, "0");
  const integer = padded.slice(0, padded.length - exponent) || "0";
  const fraction = exponent > 0 ? padded.slice(padded.length - exponent) : "";
  const sign = negative ? "-" : "";
  return fraction ? `${sign}${integer}.${fraction}` : `${sign}${integer}`;
}

export interface FormatOptions {
  /** Insert thousands separators. Default: true */
  group?: boolean;
  /** Grouping character. Default: "," */
  groupSeparator?: string;
  /** Decimal character. Default: "." */
  decimalSeparator?: string;
  /** Always show the sign ("+" for positive). Default: false */
  showPlus?: boolean;
  /** Force a "+"/"-" sign for non-zero values. Default: false */
  signed?: boolean;
}

/**
 * Formats minor units for display. Pure string math — no floating point and no
 * ICU/Intl dependency, so output is identical on every platform and locale.
 */
export function formatMinor(minor: number, exponent: number, options: FormatOptions = {}): string {
  assertSafeMinor(minor);
  const {
    group = true,
    groupSeparator = ",",
    decimalSeparator = ".",
    showPlus = false,
    signed = false,
  } = options;

  const negative = minor < 0;
  const abs = Math.abs(minor);
  const padded = String(abs).padStart(exponent + 1, "0");
  const intRaw = exponent > 0 ? padded.slice(0, padded.length - exponent) : padded;
  const fraction = exponent > 0 ? padded.slice(padded.length - exponent) : "";

  const integer = group ? groupDigits(intRaw, groupSeparator) : intRaw;
  const body = fraction ? `${integer}${decimalSeparator}${fraction}` : integer;

  if (negative) return `-${body}`;
  if (showPlus) return `+${body}`;
  if (signed) return `+${body}`;
  return body;
}

function groupDigits(digits: string, separator: string): string {
  if (separator === "") return digits;
  let out = "";
  for (let i = 0; i < digits.length; i += 1) {
    const fromEnd = digits.length - i;
    out += digits[i];
    if (fromEnd > 1 && (fromEnd - 1) % 3 === 0) out += separator;
  }
  return out;
}

export function assertSafeMinor(minor: number): void {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Invalid monetary value: ${minor} (must be a safe integer)`);
  }
  if (Math.abs(minor) > MAX_AMOUNT_MINOR * 10) {
    throw new Error(`Monetary value out of supported range: ${minor}`);
  }
}

/** Sums minor units with an overflow guard. */
export function sumMinor(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    assertSafeMinor(value);
    total += value;
  }
  assertSafeMinor(total);
  return total;
}

export function addMinor(a: number, b: number): number {
  assertSafeMinor(a);
  assertSafeMinor(b);
  const result = a + b;
  assertSafeMinor(result);
  return result;
}

export function subMinor(a: number, b: number): number {
  return addMinor(a, -b);
}

/**
 * Percentage of `part` relative to `total`, rounded to one decimal.
 * Returns null when total is 0 (an undefined ratio, not 0%).
 */
export function ratioPercent(part: number, total: number): number | null {
  if (total === 0) return null;
  // Integer math to avoid float drift: part*1000/total with half-up rounding.
  const scaled = Math.round((part * 1000) / total);
  return scaled / 10;
}

/** Formats a percentage that was produced by ratioPercent. */
export function formatPercent(value: number, fractionDigits = 0): string {
  const factor = 10 ** fractionDigits;
  const rounded = Math.round(value * factor) / factor;
  return `${rounded.toFixed(fractionDigits)}%`;
}
