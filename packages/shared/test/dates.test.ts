import { describe, expect, it } from 'vitest';
import {
  daysInMonth,
  daysInPeriod,
  getBudgetPeriod,
  getPreviousPeriod,
  isInPeriod,
  isLeapYear,
  isValidLocalDate,
  localDateFromDate,
  parseLocalDate,
} from '../src';

describe('calendar basics', () => {
  it('leap years', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2023)).toBe(false);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });
  it('days in month', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2024, 4)).toBe(30);
    expect(daysInMonth(2024, 12)).toBe(31);
  });
  it('validates dates', () => {
    expect(isValidLocalDate('2024-02-29')).toBe(true);
    expect(isValidLocalDate('2023-02-29')).toBe(false);
    expect(isValidLocalDate('2024-13-01')).toBe(false);
    expect(isValidLocalDate('2024-1-1')).toBe(false);
    expect(isValidLocalDate('2024-04-31')).toBe(false);
    expect(() => parseLocalDate('nope')).toThrow();
  });
  it('local date comes from local getters (no UTC shift)', () => {
    expect(localDateFromDate(new Date(2024, 0, 31, 23, 59, 59))).toBe('2024-01-31');
    expect(localDateFromDate(new Date(2024, 0, 1, 0, 0, 1))).toBe('2024-01-01');
  });
});

describe('getBudgetPeriod, calendar month (startDay = 1)', () => {
  it('first and last day of a month', () => {
    expect(getBudgetPeriod('2024-03-01')).toEqual({
      start: '2024-03-01',
      endExclusive: '2024-04-01',
    });
    expect(getBudgetPeriod('2024-03-31')).toEqual({
      start: '2024-03-01',
      endExclusive: '2024-04-01',
    });
  });
  it('year boundary', () => {
    expect(getBudgetPeriod('2023-12-31')).toEqual({
      start: '2023-12-01',
      endExclusive: '2024-01-01',
    });
  });
  it('leap February', () => {
    const period = getBudgetPeriod('2024-02-29');
    expect(period).toEqual({ start: '2024-02-01', endExclusive: '2024-03-01' });
    expect(daysInPeriod(period)).toBe(29);
    expect(daysInPeriod(getBudgetPeriod('2023-02-15'))).toBe(28);
  });
});

describe('getBudgetPeriod, custom start day', () => {
  it('salary on the 25th', () => {
    expect(getBudgetPeriod('2024-03-25', 25)).toEqual({
      start: '2024-03-25',
      endExclusive: '2024-04-25',
    });
    expect(getBudgetPeriod('2024-03-24', 25)).toEqual({
      start: '2024-02-25',
      endExclusive: '2024-03-25',
    });
    expect(getBudgetPeriod('2024-01-10', 25)).toEqual({
      start: '2023-12-25',
      endExclusive: '2024-01-25',
    });
  });
  it('start day 31 clamps to month end, including leap years', () => {
    expect(getBudgetPeriod('2024-02-29', 31)).toEqual({
      start: '2024-02-29',
      endExclusive: '2024-03-31',
    });
    expect(getBudgetPeriod('2024-02-28', 31)).toEqual({
      start: '2024-01-31',
      endExclusive: '2024-02-29',
    });
    expect(getBudgetPeriod('2023-03-15', 31)).toEqual({
      start: '2023-02-28',
      endExclusive: '2023-03-31',
    });
    expect(getBudgetPeriod('2024-04-30', 31)).toEqual({
      start: '2024-04-30',
      endExclusive: '2024-05-31',
    });
  });
  it('start day 30 in a non-leap February', () => {
    expect(getBudgetPeriod('2023-03-29', 30)).toEqual({
      start: '2023-02-28',
      endExclusive: '2023-03-30',
    });
  });
  it('rejects invalid start days', () => {
    for (const bad of [0, 32, 1.5, -1]) expect(() => getBudgetPeriod('2024-03-10', bad)).toThrow();
  });
  it('every date belongs to exactly its own period and periods tile without gaps', () => {
    for (const startDay of [1, 15, 28, 29, 30, 31]) {
      let date = '2023-01-01';
      let prevEnd = getBudgetPeriod(date, startDay).endExclusive;
      for (let i = 0; i < 800; i++) {
        const period = getBudgetPeriod(date, startDay);
        expect(isInPeriod(date, period)).toBe(true);
        if (period.endExclusive !== prevEnd) {
          expect(period.start).toBe(prevEnd);
          prevEnd = period.endExclusive;
        }
        const nextDay = new Date(Date.UTC(2023, 0, 1 + i + 1));
        date = nextDay.toISOString().slice(0, 10);
      }
    }
  });
});

describe('getPreviousPeriod', () => {
  it('calendar month', () => {
    expect(getPreviousPeriod('2024-03-10')).toEqual({
      start: '2024-02-01',
      endExclusive: '2024-03-01',
    });
    expect(getPreviousPeriod('2024-01-10')).toEqual({
      start: '2023-12-01',
      endExclusive: '2024-01-01',
    });
  });
  it('custom start day', () => {
    expect(getPreviousPeriod('2024-03-30', 25)).toEqual({
      start: '2024-02-25',
      endExclusive: '2024-03-25',
    });
    expect(getPreviousPeriod('2024-03-31', 31)).toEqual({
      start: '2024-02-29',
      endExclusive: '2024-03-31',
    });
  });
});
