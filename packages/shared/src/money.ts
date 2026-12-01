export type MoneyErrorCode =
  | 'UNKNOWN_CURRENCY'
  | 'INVALID_AMOUNT'
  | 'NOT_POSITIVE'
  | 'TOO_MANY_DECIMALS'
  | 'OUT_OF_RANGE'
  | 'OVERFLOW';

export class MoneyError extends Error {
  constructor(
    public readonly code: MoneyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MoneyError';
  }
}

export const MAX_TRANSACTION_MINOR = 10_000_000_000_000;

export interface CurrencyInfo {
  code: string;
  exponent: number;
  nameAr: string;
  symbolAr: string;
}

export const CURRENCIES: Readonly<Record<string, CurrencyInfo>> = {
  LYD: { code: 'LYD', exponent: 3, nameAr: 'الدينار الليبي', symbolAr: 'د.ل' },
  USD: { code: 'USD', exponent: 2, nameAr: 'الدولار الأمريكي', symbolAr: '$' },
  EUR: { code: 'EUR', exponent: 2, nameAr: 'اليورو', symbolAr: '€' },
  TND: { code: 'TND', exponent: 3, nameAr: 'الدينار التونسي', symbolAr: 'د.ت' },
  EGP: { code: 'EGP', exponent: 2, nameAr: 'الجنيه المصري', symbolAr: 'ج.م' },
  SAR: { code: 'SAR', exponent: 2, nameAr: 'الريال السعودي', symbolAr: 'ر.س' },
  AED: { code: 'AED', exponent: 2, nameAr: 'الدرهم الإماراتي', symbolAr: 'د.إ' },
  JPY: { code: 'JPY', exponent: 0, nameAr: 'الين الياباني', symbolAr: '¥' },
};

export interface FormatOptions {
  digits?: 'latn' | 'arab';
  unit?: 'none' | 'code' | 'symbol';
  grouping?: boolean;
}

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EXTENDED_ARABIC_INDIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const BIDI_MARKS = new Set(['\u200e', '\u200f', '\u061c']);
const PLAIN_NUMBER = /^(\d+(\.\d*)?|\.\d+)$/;
const GROUPED_NUMBER = /^\d{1,3}(,\d{3})+(\.\d*)?$/;

export function getCurrency(code: string): CurrencyInfo {
  if (!Object.prototype.hasOwnProperty.call(CURRENCIES, code)) {
    throw new MoneyError('UNKNOWN_CURRENCY', `Unsupported currency: ${code}`);
  }
  return CURRENCIES[code] as CurrencyInfo;
}

export function normalizeNumeralInput(input: string): string {
  let normalized = '';
  for (const character of input.trim()) {
    if (BIDI_MARKS.has(character)) continue;

    const arabicDigit = ARABIC_INDIC_DIGITS.indexOf(character);
    if (arabicDigit >= 0) {
      normalized += String(arabicDigit);
      continue;
    }

    const extendedDigit = EXTENDED_ARABIC_INDIC_DIGITS.indexOf(character);
    if (extendedDigit >= 0) {
      normalized += String(extendedDigit);
      continue;
    }

    if (character === '٫') normalized += '.';
    else if (character === '٬') normalized += ',';
    else if (character === '−') normalized += '-';
    else normalized += character;
  }
  return normalized;
}

export function parseAmount(
  input: string,
  currencyCode: string,
  options: { allowZero?: boolean } = {},
): number {
  const { exponent } = getCurrency(currencyCode);
  const normalizedInput = normalizeNumeralInput(input);

  if (normalizedInput.startsWith('-') && looksNumeric(normalizedInput.slice(1))) {
    throw new MoneyError('NOT_POSITIVE', 'Amount must be positive');
  }
  if (!looksNumeric(normalizedInput)) {
    throw new MoneyError('INVALID_AMOUNT', `Invalid amount: "${input}"`);
  }

  const [wholePart = '', fractionPart = ''] = normalizedInput.replace(/,/g, '').split('.');
  if (fractionPart.length > exponent && /[1-9]/.test(fractionPart.slice(exponent))) {
    throw new MoneyError(
      'TOO_MANY_DECIMALS',
      `${currencyCode} allows at most ${exponent} decimal places`,
    );
  }

  const paddedFraction = fractionPart.slice(0, exponent).padEnd(exponent, '0');
  const digits = (wholePart + paddedFraction).replace(/^0+(?=\d)/, '') || '0';
  if (digits.length > 15) throw new MoneyError('OUT_OF_RANGE', 'Amount is too large');

  const minorUnits = Number(digits);
  if (minorUnits === 0 && !options.allowZero) {
    throw new MoneyError('NOT_POSITIVE', 'Amount must be greater than zero');
  }
  if (minorUnits > MAX_TRANSACTION_MINOR) {
    throw new MoneyError('OUT_OF_RANGE', 'Amount is too large');
  }
  return minorUnits;
}

export function assertTransactionAmount(minorUnits: number): number {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new MoneyError('INVALID_AMOUNT', 'Amount must be an integer');
  }
  if (minorUnits <= 0) throw new MoneyError('NOT_POSITIVE', 'Amount must be greater than zero');
  if (minorUnits > MAX_TRANSACTION_MINOR) {
    throw new MoneyError('OUT_OF_RANGE', 'Amount is too large');
  }
  return minorUnits;
}

export function formatAmount(
  minorUnits: number,
  currencyCode: string,
  options: FormatOptions = {},
): string {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new MoneyError('INVALID_AMOUNT', 'Amount must be an integer');
  }
  const { exponent, code, symbolAr } = getCurrency(currencyCode);
  const isNegative = minorUnits < 0;
  const paddedDigits = String(Math.abs(minorUnits)).padStart(exponent + 1, '0');
  const wholePart = paddedDigits
    .slice(0, paddedDigits.length - exponent)
    .replace(/\B(?=(\d{3})+(?!\d))/g, options.grouping === false ? '' : ',');
  const fractionPart = exponent > 0 ? paddedDigits.slice(paddedDigits.length - exponent) : '';

  let formatted = (isNegative ? '-' : '') + wholePart + (exponent > 0 ? `.${fractionPart}` : '');
  if (options.digits === 'arab') {
    formatted = formatted
      .replace(/\d/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)] as string)
      .replace(/\./g, '٫')
      .replace(/,/g, '٬');
  }
  if (options.unit === 'code') formatted += ` ${code}`;
  if (options.unit === 'symbol') formatted += ` ${symbolAr}`;
  return formatted;
}

/**
 * Re-denominates a minor-unit amount into another currency while keeping the
 * displayed numeric value. This is not an exchange-rate conversion:
 * 1.250 LYD (1250 minor units) becomes 1.25 USD (125 minor units), not 12.50 USD.
 *
 * When the target currency has fewer decimals, the value is rounded half away
 * from zero. Throws `OVERFLOW` instead of returning an unsafe integer.
 */
export function reDenominateMinor(
  minorUnits: number,
  fromCurrencyCode: string,
  toCurrencyCode: string,
): number {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new MoneyError('INVALID_AMOUNT', 'Amount must be an integer');
  }
  const from = getCurrency(fromCurrencyCode);
  const to = getCurrency(toCurrencyCode);
  const exponentDelta = to.exponent - from.exponent;
  if (exponentDelta === 0) return minorUnits;

  if (exponentDelta > 0) {
    const scaled = minorUnits * 10 ** exponentDelta;
    if (!Number.isSafeInteger(scaled)) {
      throw new MoneyError('OVERFLOW', 'Amount is too large after re-denominating');
    }
    return scaled;
  }

  const divisor = 10 ** -exponentDelta;
  const sign = minorUnits < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(minorUnits) / divisor);
}

export function addMinor(first: number, second: number): number {
  assertSafeInteger(first);
  assertSafeInteger(second);
  const total = first + second;
  if (!Number.isSafeInteger(total)) throw new MoneyError('OVERFLOW', 'Sum exceeds safe range');
  return total;
}

export function subMinor(first: number, second: number): number {
  assertSafeInteger(first);
  assertSafeInteger(second);
  const difference = first - second;
  if (!Number.isSafeInteger(difference)) {
    throw new MoneyError('OVERFLOW', 'Difference exceeds safe range');
  }
  return difference;
}

export function sumMinor(values: readonly number[]): number {
  return values.reduce((runningTotal, value) => addMinor(runningTotal, value), 0);
}

export function ratioBasisPoints(part: number, whole: number): number {
  assertSafeInteger(part);
  assertSafeInteger(whole);
  if (part < 0 || whole <= 0) {
    throw new MoneyError('INVALID_AMOUNT', 'Ratio needs part >= 0 and whole > 0');
  }
  const bigPart = BigInt(part);
  const bigWhole = BigInt(whole);
  return Number((bigPart * 20000n + bigWhole) / (2n * bigWhole));
}

export function divideRound(total: number, count: number): number {
  assertSafeInteger(total);
  assertSafeInteger(count);
  if (count <= 0) throw new MoneyError('INVALID_AMOUNT', 'Divisor must be greater than zero');
  const bigTotal = BigInt(total);
  const bigCount = BigInt(count);
  const sign = bigTotal < 0n ? -1n : 1n;
  const magnitude = bigTotal * sign;
  return Number(sign * ((magnitude * 2n + bigCount) / (2n * bigCount)));
}

function looksNumeric(value: string): boolean {
  return PLAIN_NUMBER.test(value) || GROUPED_NUMBER.test(value);
}

function assertSafeInteger(value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError('INVALID_AMOUNT', 'Amount must be a safe integer');
  }
}
