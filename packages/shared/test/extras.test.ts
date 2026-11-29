import { describe, expect, it } from 'vitest';
import { MoneyError, addDays, dailyAllowance, dayOfWeek, divideRound, startOfWeek } from '../src';

describe('addDays', () => {
  it('crosses month, year and leap-day boundaries', () => {
    expect(addDays('2024-01-31', 1)).toBe('2024-02-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2023-02-28', 1)).toBe('2023-03-01');
    expect(addDays('2023-12-31', 1)).toBe('2024-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2024-03-10', 0)).toBe('2024-03-10');
    expect(addDays('2024-01-01', 366)).toBe('2025-01-01');
  });
});

describe('dayOfWeek and startOfWeek', () => {
  it('knows weekdays (0 = Sunday)', () => {
    expect(dayOfWeek('2024-03-10')).toBe(0);
    expect(dayOfWeek('2024-03-09')).toBe(6);
    expect(dayOfWeek('2024-02-29')).toBe(4);
  });
  it('week starts on Saturday by default', () => {
    expect(startOfWeek('2024-03-09')).toBe('2024-03-09');
    expect(startOfWeek('2024-03-10')).toBe('2024-03-09');
    expect(startOfWeek('2024-03-15')).toBe('2024-03-09');
    expect(startOfWeek('2024-03-16')).toBe('2024-03-16');
  });
  it('supports a Monday start', () => {
    expect(startOfWeek('2024-03-10', 1)).toBe('2024-03-04');
  });
});

describe('divideRound', () => {
  it('rounds half away from zero with integers only', () => {
    expect(divideRound(10, 4)).toBe(3);
    expect(divideRound(9, 4)).toBe(2);
    expect(divideRound(1, 2)).toBe(1);
    expect(divideRound(-10, 4)).toBe(-3);
    expect(divideRound(0, 7)).toBe(0);
    expect(divideRound(1000, 3)).toBe(333);
  });
  it('rejects a zero or negative divisor', () => {
    expect(() => divideRound(1, 0)).toThrow(MoneyError);
    expect(() => divideRound(1, -1)).toThrow(MoneyError);
  });
});

describe('dailyAllowance', () => {
  it('floors so the user never overspends by rounding', () => {
    expect(dailyAllowance(1000, 3)).toBe(333);
    expect(dailyAllowance(1000, 1)).toBe(1000);
  });
  it('is zero when nothing remains or the budget is exceeded', () => {
    expect(dailyAllowance(0, 5)).toBe(0);
    expect(dailyAllowance(-500, 5)).toBe(0);
  });
  it('rejects invalid input', () => {
    expect(() => dailyAllowance(100, 0)).toThrow();
    expect(() => dailyAllowance(1.5, 2)).toThrow();
  });
});
