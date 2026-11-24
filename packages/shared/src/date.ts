/**
 * Calendar helpers.
 *
 * All dates that affect reporting are handled as *calendar dates* in the
 * user's local timezone, represented as "YYYY-MM-DD" strings. Storing a single
 * UTC instant and deriving the calendar day from it is the classic source of
 * "my transaction jumped to the previous month" bugs, so we keep the two
 * concepts separate (`occurred_on` vs `occurred_at`).
 *
 * Arithmetic is done on UTC midnights, which makes it immune to DST shifts.
 */

export interface YMD {
  year: number;
  /** 1-12 */
  month: number;
  /** 1-31 */
  day: number;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function parseISODate(iso: string): YMD | null {
  const match = ISO_DATE_RE.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function isValidISODate(iso: string): boolean {
  return parseISODate(iso) !== null;
}

export function toISODate({ year, month, day }: YMD): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/** Local calendar date of a Date instance (not UTC). */
export function localISODate(date: Date = new Date()): string {
  return toISODate({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() });
}

export function addDays(iso: string, days: number): string {
  const parsed = parseISODate(iso);
  if (!parsed) throw new Error(`Invalid ISO date: ${iso}`);
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  dt.setUTCDate(dt.getUTCDate() + days);
  return toISODate({
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  });
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  if (!a || !b) throw new Error("Invalid ISO date");
  const start = Date.UTC(a.year, a.month - 1, a.day);
  const end = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((end - start) / 86_400_000);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekdayIndex(iso: string): number {
  const p = parseISODate(iso);
  if (!p) throw new Error(`Invalid ISO date: ${iso}`);
  return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
}

/** "YYYY-MM" */
export function monthKey(iso: string): string {
  const p = parseISODate(iso);
  if (!p) throw new Error(`Invalid ISO date: ${iso}`);
  return `${p.year}-${pad2(p.month)}`;
}

export function parseMonthKey(key: string): { year: number; month: number } {
  const match = MONTH_KEY_RE.exec(key);
  if (!match) throw new Error(`Invalid month key: ${key}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error(`Invalid month key: ${key}`);
  return { year, month };
}

export function shiftMonthKey(key: string, delta: number): string {
  const { year, month } = parseMonthKey(key);
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return `${nextYear}-${pad2(nextMonth)}`;
}

export function isValidMonthKey(key: string): boolean {
  try {
    parseMonthKey(key);
    return true;
  } catch {
    return false;
  }
}

export interface BudgetPeriod {
  /** First day of the period, inclusive. */
  start: string;
  /** Last day of the period, inclusive. */
  end: string;
  /** "YYYY-MM" of the month the period starts in. */
  key: string;
  /** Number of days in the period. */
  days: number;
}

function periodStartForMonth(year: number, month: number, startDay: number): string {
  const day = Math.min(Math.max(1, startDay), daysInMonth(year, month));
  return toISODate({ year, month, day });
}

/**
 * Resolves the budget period that contains `iso`, given the user's
 * `monthStartDay` preference (e.g. 25 when salary lands on the 25th).
 *
 * With monthStartDay = 1 the period is the plain calendar month.
 */
export function periodForDate(iso: string, monthStartDay = 1): BudgetPeriod {
  const parsed = parseISODate(iso);
  if (!parsed) throw new Error(`Invalid ISO date: ${iso}`);
  const effectiveStartDay = Math.min(
    Math.max(1, monthStartDay),
    daysInMonth(parsed.year, parsed.month),
  );
  const currentKey = `${parsed.year}-${pad2(parsed.month)}`;
  const key = parsed.day >= effectiveStartDay ? currentKey : shiftMonthKey(currentKey, -1);
  return periodForKey(key, monthStartDay);
}

/** Resolves a period from its "YYYY-MM" key (the month the period starts in). */
export function periodForKey(key: string, monthStartDay = 1): BudgetPeriod {
  const { year, month } = parseMonthKey(key);
  const start = periodStartForMonth(year, month, monthStartDay);
  const nextKey = shiftMonthKey(key, 1);
  const next = parseMonthKey(nextKey);
  const nextStart = periodStartForMonth(next.year, next.month, monthStartDay);
  const end = addDays(nextStart, -1);
  return { start, end, key, days: daysBetween(start, end) + 1 };
}

export function currentPeriod(todayISO: string = localISODate(), monthStartDay = 1): BudgetPeriod {
  return periodForDate(todayISO, monthStartDay);
}

/** Lists period keys for the last `count` periods, oldest first. */
export function lastPeriodKeys(key: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) keys.push(shiftMonthKey(key, -i));
  return keys;
}

export function enumerateDays(startISO: string, endISO: string): string[] {
  const total = daysBetween(startISO, endISO);
  if (total < 0) return [];
  const out: string[] = [];
  for (let i = 0; i <= total; i += 1) out.push(addDays(startISO, i));
  return out;
}

export const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
] as const;

export const ARABIC_WEEKDAYS = [
  "الأحد",
  "الإثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
] as const;

/** "24 نوفمبر 2026" */
export function formatArabicDate(iso: string, options: { year?: boolean } = {}): string {
  const parsed = parseISODate(iso);
  if (!parsed) return iso;
  const month = ARABIC_MONTHS[parsed.month - 1];
  return options.year === false
    ? `${parsed.day} ${month}`
    : `${parsed.day} ${month} ${parsed.year}`;
}

/** "نوفمبر 2026" */
export function formatArabicMonth(key: string): string {
  const { year, month } = parseMonthKey(key);
  return `${ARABIC_MONTHS[month - 1]} ${year}`;
}

/** "اليوم" / "أمس" / "قبل 3 أيام" / formatted date */
export function relativeDayLabel(iso: string, today: string = localISODate()): string {
  const diff = daysBetween(iso, today);
  if (diff === 0) return "اليوم";
  if (diff === 1) return "أمس";
  if (diff > 1 && diff <= 6) return `قبل ${diff} أيام`;
  return formatArabicDate(iso);
}

export function nowISOString(date: Date = new Date()): string {
  return date.toISOString();
}

/** Start/end of the week (Sunday-based) containing `iso`. */
export function weekRange(iso: string): { start: string; end: string } {
  const dow = weekdayIndex(iso);
  const start = addDays(iso, -dow);
  return { start, end: addDays(start, 6) };
}
