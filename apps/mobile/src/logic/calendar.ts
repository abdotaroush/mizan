import { addDays, dayOfWeek, daysInMonth, formatLocalDate, parseLocalDate } from '@mizan/shared';
import type { LocalDate } from '@mizan/shared';

export interface MonthCursor {
  year: number;
  month: number;
}

export function buildMonthGrid(cursor: MonthCursor, weekStartsOn = 6): (LocalDate | null)[][] {
  const firstDay = formatLocalDate({ year: cursor.year, month: cursor.month, day: 1 });
  const leadingBlanks = (dayOfWeek(firstDay) - weekStartsOn + 7) % 7;
  const cells: (LocalDate | null)[] = Array(leadingBlanks).fill(null);

  for (let day = 1; day <= daysInMonth(cursor.year, cursor.month); day++) {
    cells.push(formatLocalDate({ year: cursor.year, month: cursor.month, day }));
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (LocalDate | null)[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

export function shiftMonthCursor(cursor: MonthCursor, offset: number): MonthCursor {
  const monthIndex = cursor.year * 12 + (cursor.month - 1) + offset;
  return { year: Math.floor(monthIndex / 12), month: (monthIndex % 12) + 1 };
}

export function cursorOf(date: LocalDate): MonthCursor {
  const { year, month } = parseLocalDate(date);
  return { year, month };
}

export function yesterdayOf(date: LocalDate): LocalDate {
  return addDays(date, -1);
}
