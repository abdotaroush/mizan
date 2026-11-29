export type LocalDate = string;

export class DateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DateError';
  }
}

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export interface Period {
  start: LocalDate;
  endExclusive: LocalDate;
}

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MILLISECONDS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function parseLocalDate(value: LocalDate): DateParts {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) throw new DateError(`Invalid date format: "${value}" (expected YYYY-MM-DD)`);

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const isRealDate =
    year >= 1000 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
  if (!isRealDate) throw new DateError(`Invalid calendar date: "${value}"`);
  return { year, month, day };
}

export function isValidLocalDate(value: string): boolean {
  try {
    parseLocalDate(value);
    return true;
  } catch {
    return false;
  }
}

export function formatLocalDate({ year, month, day }: DateParts): LocalDate {
  const paddedYear = String(year).padStart(4, '0');
  const paddedMonth = String(month).padStart(2, '0');
  const paddedDay = String(day).padStart(2, '0');
  return `${paddedYear}-${paddedMonth}-${paddedDay}`;
}

export function localDateFromDate(instant: Date): LocalDate {
  return formatLocalDate({
    year: instant.getFullYear(),
    month: instant.getMonth() + 1,
    day: instant.getDate(),
  });
}

export function compareLocalDate(first: LocalDate, second: LocalDate): number {
  parseLocalDate(first);
  parseLocalDate(second);
  if (first < second) return -1;
  return first > second ? 1 : 0;
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  const fromParts = parseLocalDate(from);
  const toParts = parseLocalDate(to);
  const fromMilliseconds = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toMilliseconds = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.round((toMilliseconds - fromMilliseconds) / MILLISECONDS_PER_DAY);
}

export function getBudgetPeriod(date: LocalDate, startDay = 1): Period {
  assertValidStartDay(startDay);
  const { year, month, day } = parseLocalDate(date);

  const startsThisMonth = day >= startDayInMonth(year, month, startDay).day;
  const periodMonth = startsThisMonth ? { year, month } : shiftMonth(year, month, -1);
  const nextMonth = shiftMonth(periodMonth.year, periodMonth.month, 1);

  return {
    start: formatLocalDate(startDayInMonth(periodMonth.year, periodMonth.month, startDay)),
    endExclusive: formatLocalDate(startDayInMonth(nextMonth.year, nextMonth.month, startDay)),
  };
}

export function getPreviousPeriod(date: LocalDate, startDay = 1): Period {
  const currentPeriod = getBudgetPeriod(date, startDay);
  const { year, month, day } = parseLocalDate(currentPeriod.start);

  let dayBeforeStart: DateParts = { year, month, day: day - 1 };
  if (day === 1) {
    const previousMonth = shiftMonth(year, month, -1);
    dayBeforeStart = {
      ...previousMonth,
      day: daysInMonth(previousMonth.year, previousMonth.month),
    };
  }
  return getBudgetPeriod(formatLocalDate(dayBeforeStart), startDay);
}

export function addDays(date: LocalDate, dayCount: number): LocalDate {
  const { year, month, day } = parseLocalDate(date);
  const shifted = new Date(Date.UTC(year, month - 1, day + dayCount));
  return formatLocalDate({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  });
}

export function dayOfWeek(date: LocalDate): number {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function startOfWeek(date: LocalDate, weekStartsOn = 6): LocalDate {
  const daysSinceWeekStart = (dayOfWeek(date) - weekStartsOn + 7) % 7;
  return addDays(date, -daysSinceWeekStart);
}

export function daysInPeriod(period: Period): number {
  return daysBetween(period.start, period.endExclusive);
}

export function isInPeriod(date: LocalDate, period: Period): boolean {
  return (
    compareLocalDate(date, period.start) >= 0 && compareLocalDate(date, period.endExclusive) < 0
  );
}

function shiftMonth(year: number, month: number, offset: number): { year: number; month: number } {
  const monthIndex = year * 12 + (month - 1) + offset;
  return { year: Math.floor(monthIndex / 12), month: (monthIndex % 12) + 1 };
}

function startDayInMonth(year: number, month: number, startDay: number): DateParts {
  return { year, month, day: Math.min(startDay, daysInMonth(year, month)) };
}

function assertValidStartDay(startDay: number): void {
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 31) {
    throw new DateError(`Budget start day must be an integer 1-31, got ${startDay}`);
  }
}
