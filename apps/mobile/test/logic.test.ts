import { describe, expect, it } from 'vitest';
import { DataError } from '../src/data/errors';
import { applyKey, displayAmountEntry, entryFromAmountText } from '../src/logic/amountEntry';
import type { KeypadKey } from '../src/logic/amountEntry';
import { buildMonthGrid, cursorOf, shiftMonthCursor } from '../src/logic/calendar';
import { describeError } from '../src/logic/errorMessages';
import {
  formatDayHeading,
  formatPeriodLabel,
  formatPercent,
  toDigitStyle,
} from '../src/logic/labels';
import { MoneyError, parseAmount } from '@mizan/shared';

function typeKeys(keys: KeypadKey[], currency = 'LYD', start = ''): string {
  return keys.reduce((entry, key) => applyKey(entry, key, currency), start);
}

describe('keypad entry', () => {
  it('builds numbers digit by digit', () => {
    expect(typeKeys(['1', '2', '5'])).toBe('125');
  });
  it('avoids leading zeros', () => {
    expect(typeKeys(['0', '0', '5'])).toBe('5');
    expect(typeKeys(['0', '0'])).toBe('0');
  });
  it('starts a decimal with a leading zero and allows one separator', () => {
    expect(typeKeys(['.'])).toBe('0.');
    expect(typeKeys(['1', '.', '.', '5'])).toBe('1.5');
  });
  it('limits decimals to the currency precision', () => {
    expect(typeKeys(['1', '.', '2', '3', '4', '5'], 'LYD')).toBe('1.234');
    expect(typeKeys(['1', '.', '2', '3', '4'], 'USD')).toBe('1.23');
  });
  it('ignores the decimal key for zero-decimal currencies', () => {
    expect(typeKeys(['5', '.', '2'], 'JPY')).toBe('52');
  });
  it('stops at the largest amount the app allows, never producing an unsavable value', () => {
    const maxed = typeKeys(Array(20).fill('9') as KeypadKey[]);
    expect(() => parseAmount(maxed, 'LYD')).not.toThrow();
    expect(applyKey(maxed, '9', 'LYD')).toBe(maxed);
    const exactLimit = typeKeys(['1', ...Array(10).fill('0')] as KeypadKey[]);
    expect(exactLimit).toBe('10000000000');
    expect(applyKey(exactLimit, '0', 'LYD')).toBe(exactLimit);
    expect(typeKeys([...Array(10).fill('9'), '.', '9', '9', '9'] as KeypadKey[])).toBe(
      '9999999999.999',
    );
  });
  it('supports backspace and clear', () => {
    expect(typeKeys(['1', '2', 'back'])).toBe('1');
    expect(typeKeys(['back'])).toBe('');
    expect(typeKeys(['1', '2', 'clear'])).toBe('');
    expect(typeKeys(['1', '.', '5', 'back', 'back'])).toBe('1');
  });
  it('always produces text that parseAmount accepts', () => {
    for (const entry of ['5', '0.5', '12.', '1234.567', '9999999999.999']) {
      expect(() => parseAmount(entry, 'LYD')).not.toThrow();
    }
  });
});

describe('amount display', () => {
  it('groups thousands and keeps a typed trailing dot', () => {
    expect(displayAmountEntry('1234567.5', 'latn')).toBe('1,234,567.5');
    expect(displayAmountEntry('12.', 'latn')).toBe('12.');
    expect(displayAmountEntry('', 'latn')).toBe('0');
  });
  it('can use Arabic digits', () => {
    expect(displayAmountEntry('1234.5', 'arab')).toBe('١٬٢٣٤٫٥');
  });
  it('re-reads stored amounts for editing', () => {
    expect(entryFromAmountText('1,234.500')).toBe('1234.500');
    expect(entryFromAmountText('١٢٫٥')).toBe('12.5');
    expect(entryFromAmountText('abc')).toBe('');
  });
});

describe('calendar grid', () => {
  it('lays out a leap February with a Saturday week start', () => {
    const weeks = buildMonthGrid({ year: 2024, month: 2 });
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    const days = weeks.flat().filter(Boolean);
    expect(days).toHaveLength(29);
    expect(days[0]).toBe('2024-02-01');
    expect(days[28]).toBe('2024-02-29');
    expect(weeks[0]?.indexOf('2024-02-01')).toBe(5);
  });
  it('puts the 1st in the first column when the month starts on the week start', () => {
    const weeks = buildMonthGrid({ year: 2024, month: 6 });
    expect(weeks[0]?.[0]).toBe('2024-06-01');
  });
  it('supports a different week start', () => {
    expect(buildMonthGrid({ year: 2024, month: 3 }, 0)[0]?.indexOf('2024-03-01')).toBe(5);
  });
  it('navigates across year boundaries', () => {
    expect(shiftMonthCursor({ year: 2024, month: 1 }, -1)).toEqual({ year: 2023, month: 12 });
    expect(shiftMonthCursor({ year: 2023, month: 12 }, 1)).toEqual({ year: 2024, month: 1 });
    expect(shiftMonthCursor({ year: 2024, month: 6 }, 18)).toEqual({ year: 2025, month: 12 });
    expect(cursorOf('2024-02-29')).toEqual({ year: 2024, month: 2 });
  });
});

describe('labels', () => {
  it('formats headings, periods and percentages', () => {
    expect(formatDayHeading('2024-03-15', '2024-03-15', 'latn')).toBe('اليوم');
    expect(formatDayHeading('2024-03-14', '2024-03-15', 'latn')).toBe('الخميس، 14 مارس');
    expect(formatPeriodLabel('2024-03-01', '2024-04-01', 'latn')).toBe('مارس 2024');
    expect(formatPeriodLabel('2024-02-25', '2024-03-25', 'latn')).toBe('25 فبراير - 25 مارس');
    expect(formatPercent(3333, 'latn')).toBe('33%');
    expect(toDigitStyle('15 مارس 2024', 'arab')).toBe('١٥ مارس ٢٠٢٤');
  });
});

describe('error messages', () => {
  it('maps known errors to Arabic and never leaks internals', () => {
    expect(describeError(new MoneyError('NOT_POSITIVE', 'x'))).toContain('أكبر من صفر');
    expect(describeError(new DataError('CONFLICT', 'internal detail'))).not.toContain('internal');
    expect(describeError(new Error('SELECT * FROM secrets'))).not.toContain('SELECT');
    expect(describeError('weird')).toBe('حدث خطأ غير متوقع. حاول مرة أخرى.');
  });
});
