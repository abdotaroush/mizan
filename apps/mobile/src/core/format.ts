import {
  formatArabicDate,
  formatArabicMonth,
  formatMinor,
  formatPercent,
  getCurrencyOrDefault,
  parseAmountToMinor,
  relativeDayLabel,
  toMajorString,
  type FormatOptions,
} from "@mizan/shared";
import type { NumeralStyle } from "@/db/types";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

export function toArabicNumerals(value: string): string {
  return value.replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)] ?? digit);
}

export interface FormatterOptions {
  currency: string;
  numeralStyle: NumeralStyle;
}

export interface Formatter {
  currency: string;
  exponent: number;
  symbol: string;
  /** "1,250.500" */
  money(minor: number, options?: FormatOptions): string;
  /** "1,250.500 د.ل" */
  moneyWithSymbol(minor: number, options?: FormatOptions): string;
  /** "+1,250.500" / "−1,250.500" */
  signedMoney(minor: number, direction: "in" | "out"): string;
  /** "12.345" without grouping — used for CSV and inputs */
  plain(minor: number): string;
  /** "1,250" or "12,340" */
  integer(value: number): string;
  /** "33.3%" */
  percent(value: number, fractionDigits?: number): string;
  /** "24 نوفمبر 2026" */
  date(iso: string): string;
  /** "نوفمبر 2026" */
  month(key: string): string;
  /** "اليوم" / "أمس" / date */
  relativeDate(iso: string, today?: string): string;
  /** Converts a user-entered string into minor units (null when invalid). */
  parse(input: string): number | null;
  /** Renders typed digits with grouping for the amount display. */
  formatInput(raw: string): string;
  numerals(value: string): string;
}

export function createFormatter(options: FormatterOptions): Formatter {
  const currency = getCurrencyOrDefault(options.currency);
  const arabic = options.numeralStyle === "arab";
  const numerals = (value: string) => (arabic ? toArabicNumerals(value) : value);

  return {
    currency: currency.code,
    exponent: currency.exponent,
    symbol: currency.symbol,
    money: (minor, opts) =>
      numerals(formatMinor(minor, currency.exponent, { groupSeparator: ",", ...opts })),
    moneyWithSymbol: (minor, opts) =>
      `${numerals(formatMinor(minor, currency.exponent, { groupSeparator: ",", ...opts }))} ${currency.symbol}`,
    signedMoney: (minor, direction) => {
      const sign = direction === "out" ? "-" : "+";
      return `${sign}${numerals(formatMinor(Math.abs(minor), currency.exponent, { groupSeparator: "," }))}`;
    },
    plain: (minor) => toMajorString(minor, currency.exponent),
    integer: (value) => numerals(formatMinor(value, 0, { groupSeparator: "," })),
    percent: (value, fractionDigits = 0) => numerals(formatPercent(value, fractionDigits)),
    date: (iso) => numerals(formatArabicDate(iso)),
    month: (key) => numerals(formatArabicMonth(key)),
    relativeDate: (iso, today) => numerals(relativeDayLabel(iso, today)),
    parse: (input) => parseAmountToMinor(input, currency.exponent),
    formatInput: (raw) => {
      if (!raw) return "";
      const [intPart = "", fracPart] = raw.split(".");
      const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      const body = fracPart !== undefined ? `${grouped}.${fracPart}` : grouped;
      return numerals(body);
    },
    numerals,
  };
}

/** "12.5" -> "12,500" style display while the user types in a non-decimal slot. */
export function describeAmountInput(raw: string, formatter: Formatter): string {
  return formatter.formatInput(raw);
}
