import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSACTION_MINOR,
  MoneyError,
  addMinor,
  assertTransactionAmount,
  formatAmount,
  getCurrency,
  normalizeNumeralInput,
  parseAmount,
  ratioBasisPoints,
  reDenominateMinor,
  subMinor,
  sumMinor,
} from '../src';

const errorCodeOf = (action: () => unknown) => {
  try {
    action();
  } catch (error) {
    return (error as MoneyError).code;
  }
  return 'NO_ERROR';
};

describe('currencies', () => {
  it('knows per-currency precision', () => {
    expect(getCurrency('LYD').exponent).toBe(3);
    expect(getCurrency('USD').exponent).toBe(2);
    expect(getCurrency('JPY').exponent).toBe(0);
  });
  it('rejects unknown codes and prototype keys', () => {
    expect(errorCodeOf(() => getCurrency('XXX'))).toBe('UNKNOWN_CURRENCY');
    expect(errorCodeOf(() => getCurrency('toString'))).toBe('UNKNOWN_CURRENCY');
  });
});

describe('reDenominateMinor', () => {
  it('keeps the numeric value across precisions', () => {
    expect(reDenominateMinor(1250, 'LYD', 'USD')).toBe(125);
    expect(reDenominateMinor(1250, 'LYD', 'JPY')).toBe(1);
    expect(reDenominateMinor(1999, 'USD', 'LYD')).toBe(19990);
    expect(reDenominateMinor(500, 'JPY', 'USD')).toBe(50000);
    expect(reDenominateMinor(1250, 'LYD', 'LYD')).toBe(1250);
  });

  it('rounds half away from zero when precision is reduced', () => {
    expect(reDenominateMinor(1234, 'LYD', 'USD')).toBe(123);
    expect(reDenominateMinor(1235, 'LYD', 'USD')).toBe(124);
    expect(reDenominateMinor(-1235, 'LYD', 'USD')).toBe(-124);
    expect(reDenominateMinor(0, 'LYD', 'USD')).toBe(0);
  });

  it('rejects unknown currencies and unsafe results', () => {
    expect(errorCodeOf(() => reDenominateMinor(1, 'LYD', 'XXX'))).toBe('UNKNOWN_CURRENCY');
    expect(errorCodeOf(() => reDenominateMinor(1.5, 'LYD', 'USD'))).toBe('INVALID_AMOUNT');
    expect(errorCodeOf(() => reDenominateMinor(Number.MAX_SAFE_INTEGER, 'JPY', 'LYD'))).toBe(
      'OVERFLOW',
    );
  });
});

describe('parseAmount', () => {
  it('parses LYD with 3 decimals exactly', () => {
    expect(parseAmount('12.5', 'LYD')).toBe(12500);
    expect(parseAmount('0.001', 'LYD')).toBe(1);
    expect(parseAmount('1.250', 'LYD')).toBe(1250);
  });
  it('parses 2-decimal and 0-decimal currencies', () => {
    expect(parseAmount('19.99', 'USD')).toBe(1999);
    expect(parseAmount('500', 'JPY')).toBe(500);
  });
  it('avoids float errors (0.1 + 0.2 style inputs)', () => {
    expect(addMinor(parseAmount('0.1', 'USD'), parseAmount('0.2', 'USD'))).toBe(30);
    expect(parseAmount('1.005', 'LYD')).toBe(1005);
  });
  it('accepts Arabic-Indic digits and separators', () => {
    expect(parseAmount('١٢٫٥٠٠', 'LYD')).toBe(12500);
    expect(parseAmount('۱۲۳', 'LYD')).toBe(123000);
    expect(normalizeNumeralInput('\u200f١٢')).toBe('12');
  });
  it('accepts valid thousands grouping and leading/trailing dot', () => {
    expect(parseAmount('1,234.5', 'LYD')).toBe(1234500);
    expect(parseAmount('١٬٢٣٤', 'LYD')).toBe(1234000);
    expect(parseAmount('.5', 'LYD')).toBe(500);
    expect(parseAmount('5.', 'LYD')).toBe(5000);
  });
  it('rejects ambiguous comma decimals instead of guessing', () => {
    expect(errorCodeOf(() => parseAmount('12,5', 'LYD'))).toBe('INVALID_AMOUNT');
    expect(errorCodeOf(() => parseAmount('1,2345', 'LYD'))).toBe('INVALID_AMOUNT');
  });
  it('rejects zero by default, allows it on request', () => {
    expect(errorCodeOf(() => parseAmount('0', 'LYD'))).toBe('NOT_POSITIVE');
    expect(errorCodeOf(() => parseAmount('0.000', 'LYD'))).toBe('NOT_POSITIVE');
    expect(parseAmount('0', 'LYD', { allowZero: true })).toBe(0);
  });
  it('rejects negative values', () => {
    expect(errorCodeOf(() => parseAmount('-5', 'LYD'))).toBe('NOT_POSITIVE');
    expect(errorCodeOf(() => parseAmount('−5', 'LYD'))).toBe('NOT_POSITIVE');
  });
  it('rejects garbage and empty input', () => {
    for (const bad of ['', ' ', 'abc', '1e5', '1.2.3', '1 000', '--1', '.', '+5', '0x10']) {
      expect(errorCodeOf(() => parseAmount(bad, 'LYD'))).toBe('INVALID_AMOUNT');
    }
  });
  it('rejects too many decimals but tolerates trailing zeros', () => {
    expect(errorCodeOf(() => parseAmount('1.2345', 'LYD'))).toBe('TOO_MANY_DECIMALS');
    expect(errorCodeOf(() => parseAmount('1.5', 'JPY'))).toBe('TOO_MANY_DECIMALS');
    expect(parseAmount('1.2500', 'LYD')).toBe(1250);
    expect(parseAmount('1.50', 'USD')).toBe(150);
  });
  it('enforces the upper bound without precision loss', () => {
    expect(parseAmount('10000000000', 'LYD')).toBe(MAX_TRANSACTION_MINOR);
    expect(errorCodeOf(() => parseAmount('10000000000.001', 'LYD'))).toBe('OUT_OF_RANGE');
    expect(errorCodeOf(() => parseAmount('99999999999999999999', 'LYD'))).toBe('OUT_OF_RANGE');
    expect(errorCodeOf(() => parseAmount('9007199254740993', 'JPY'))).toBe('OUT_OF_RANGE');
  });
});

describe('assertTransactionAmount', () => {
  it('accepts valid and rejects invalid stored values', () => {
    expect(assertTransactionAmount(1)).toBe(1);
    expect(errorCodeOf(() => assertTransactionAmount(0))).toBe('NOT_POSITIVE');
    expect(errorCodeOf(() => assertTransactionAmount(-1))).toBe('NOT_POSITIVE');
    expect(errorCodeOf(() => assertTransactionAmount(1.5))).toBe('INVALID_AMOUNT');
    expect(errorCodeOf(() => assertTransactionAmount(NaN))).toBe('INVALID_AMOUNT');
    expect(errorCodeOf(() => assertTransactionAmount(MAX_TRANSACTION_MINOR + 1))).toBe(
      'OUT_OF_RANGE',
    );
  });
});

describe('formatAmount', () => {
  it('formats exactly per currency precision', () => {
    expect(formatAmount(12500, 'LYD')).toBe('12.500');
    expect(formatAmount(1, 'LYD')).toBe('0.001');
    expect(formatAmount(0, 'LYD')).toBe('0.000');
    expect(formatAmount(1999, 'USD')).toBe('19.99');
    expect(formatAmount(500, 'JPY')).toBe('500');
  });
  it('groups thousands and handles negatives', () => {
    expect(formatAmount(1234567890, 'LYD')).toBe('1,234,567.890');
    expect(formatAmount(-1500, 'USD')).toBe('-15.00');
  });
  it('can omit thousands grouping (used by CSV export)', () => {
    expect(formatAmount(1234567890, 'LYD', { grouping: false })).toBe('1234567.890');
    expect(formatAmount(500, 'JPY', { grouping: false })).toBe('500');
  });
  it('supports Arabic digits and units', () => {
    expect(formatAmount(1234500, 'LYD', { digits: 'arab' })).toBe('١٬٢٣٤٫٥٠٠');
    expect(formatAmount(12500, 'LYD', { unit: 'code' })).toBe('12.500 LYD');
    expect(formatAmount(12500, 'LYD', { unit: 'symbol' })).toBe('12.500 د.ل');
  });
  it('round-trips with parseAmount', () => {
    for (const minor of [1, 999, 1000, 12345, 987654321]) {
      expect(parseAmount(formatAmount(minor, 'LYD'), 'LYD')).toBe(minor);
    }
  });
  it('rejects non-integers', () => {
    expect(errorCodeOf(() => formatAmount(1.5, 'LYD'))).toBe('INVALID_AMOUNT');
  });
});

describe('checked arithmetic', () => {
  it('adds, subtracts, sums', () => {
    expect(addMinor(1, 2)).toBe(3);
    expect(subMinor(1, 3)).toBe(-2);
    expect(sumMinor([])).toBe(0);
    expect(sumMinor([100, 200, 300])).toBe(600);
  });
  it('throws on overflow instead of losing precision', () => {
    expect(errorCodeOf(() => addMinor(Number.MAX_SAFE_INTEGER, 1))).toBe('OVERFLOW');
    expect(errorCodeOf(() => subMinor(-Number.MAX_SAFE_INTEGER, 1))).toBe('OVERFLOW');
    expect(errorCodeOf(() => addMinor(0.5, 1))).toBe('INVALID_AMOUNT');
  });
  it('sums large lists of max-size transactions safely until the bound', () => {
    expect(sumMinor(Array(100).fill(MAX_TRANSACTION_MINOR))).toBe(100 * MAX_TRANSACTION_MINOR);
    expect(errorCodeOf(() => sumMinor(Array(1000).fill(MAX_TRANSACTION_MINOR)))).toBe('OVERFLOW');
  });
});

describe('ratioBasisPoints', () => {
  it('rounds half up and handles extremes', () => {
    expect(ratioBasisPoints(1, 3)).toBe(3333);
    expect(ratioBasisPoints(2, 3)).toBe(6667);
    expect(ratioBasisPoints(0, 100)).toBe(0);
    expect(ratioBasisPoints(150, 100)).toBe(15000);
    expect(ratioBasisPoints(MAX_TRANSACTION_MINOR, MAX_TRANSACTION_MINOR)).toBe(10000);
  });
  it('rejects invalid input', () => {
    expect(errorCodeOf(() => ratioBasisPoints(1, 0))).toBe('INVALID_AMOUNT');
    expect(errorCodeOf(() => ratioBasisPoints(-1, 5))).toBe('INVALID_AMOUNT');
  });
});
