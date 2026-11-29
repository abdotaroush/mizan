import { addDays, daysBetween, daysInPeriod, startOfWeek } from '@mizan/shared';
import type { LocalDate, Period } from '@mizan/shared';
import type { DailyPoint, WeeklyPoint } from '../types';

export function elapsedDaysIn(period: Period, today: LocalDate): number {
  if (today < period.start) return 0;
  if (today >= period.endExclusive) return daysInPeriod(period);
  return daysBetween(period.start, today) + 1;
}

export function fillDailySeries(
  totals: DailyPoint[],
  fromDate: LocalDate,
  toDateExclusive: LocalDate,
): DailyPoint[] {
  const totalsByDate = new Map(totals.map((point) => [point.date, point.totalMinor]));
  const series: DailyPoint[] = [];
  for (let date = fromDate; date < toDateExclusive; date = addDays(date, 1)) {
    series.push({ date, totalMinor: totalsByDate.get(date) ?? 0 });
  }
  return series;
}

export function groupByWeek(daily: DailyPoint[], weekStartsOn = 6): WeeklyPoint[] {
  const weeks = new Map<LocalDate, number>();
  for (const point of daily) {
    const weekStart = startOfWeek(point.date, weekStartsOn);
    weeks.set(weekStart, (weeks.get(weekStart) ?? 0) + point.totalMinor);
  }
  return [...weeks.entries()]
    .sort(([first], [second]) => (first < second ? -1 : 1))
    .map(([weekStart, totalMinor]) => ({ weekStart, totalMinor }));
}
