import { describe, expect, it } from "vitest";
import {
  addDays,
  currentPeriod,
  daysBetween,
  daysInMonth,
  formatArabicDate,
  formatArabicMonth,
  lastPeriodKeys,
  localISODate,
  monthKey,
  periodForDate,
  periodForKey,
  relativeDayLabel,
  shiftMonthKey,
  weekRange,
  weekdayIndex,
} from "../src/date";

describe("addDays / daysBetween", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29"); // leap year
    expect(addDays("2026-01-01", 365)).toBe("2027-01-01");
  });

  it("never drifts because of DST (UTC midnight arithmetic)", () => {
    // Libya currently has no DST; Europe does. Pick dates around a DST switch.
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
  });

  it("computes differences", () => {
    expect(daysBetween("2026-01-01", "2026-01-01")).toBe(0);
    expect(daysBetween("2026-01-01", "2026-02-01")).toBe(31);
    expect(daysBetween("2026-02-01", "2026-01-01")).toBe(-31);
    expect(daysBetween("2028-02-01", "2028-03-01")).toBe(29);
  });
});

describe("daysInMonth / weekdays", () => {
  it("knows month lengths", () => {
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28); // not a leap year
    expect(daysInMonth(2000, 2)).toBe(29);
  });

  it("indexes weekdays from Sunday", () => {
    expect(weekdayIndex("2026-11-22")).toBe(0); // Sunday
    expect(weekdayIndex("2026-11-24")).toBe(2); // Tuesday
    expect(weekdayIndex("2026-11-28")).toBe(6); // Saturday
  });

  it("computes a Sunday-based week", () => {
    expect(weekRange("2026-11-24")).toEqual({ start: "2026-11-22", end: "2026-11-28" });
    expect(weekRange("2026-11-22")).toEqual({ start: "2026-11-22", end: "2026-11-28" });
  });
});

describe("monthKey helpers", () => {
  it("builds and shifts keys", () => {
    expect(monthKey("2026-11-24")).toBe("2026-11");
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthKey("2026-06", -18)).toBe("2024-12");
    expect(lastPeriodKeys("2026-03", 3)).toEqual(["2026-01", "2026-02", "2026-03"]);
  });
});

describe("budget periods", () => {
  it("matches calendar months when monthStartDay is 1", () => {
    const p = periodForDate("2026-11-24", 1);
    expect(p.start).toBe("2026-11-01");
    expect(p.end).toBe("2026-11-30");
    expect(p.days).toBe(30);
  });

  it("supports a custom start day (salary on the 25th)", () => {
    const p = periodForDate("2026-11-24", 25);
    expect(p.key).toBe("2026-10");
    expect(p.start).toBe("2026-10-25");
    expect(p.end).toBe("2026-11-24");
    expect(p.days).toBe(31);

    const onStart = periodForDate("2026-11-25", 25);
    expect(onStart.start).toBe("2026-11-25");
    expect(onStart.end).toBe("2026-12-24");
  });

  it("keeps periods contiguous across short months", () => {
    const jan = periodForKey("2026-01", 30);
    const feb = periodForKey("2026-02", 30);
    expect(jan.start).toBe("2026-01-30");
    expect(jan.end).toBe("2026-02-27");
    expect(feb.start).toBe("2026-02-28"); // clamped to end of February
    expect(feb.end).toBe("2026-03-29");
    expect(daysBetween(jan.end, feb.start)).toBe(1);
  });

  it("assigns the clamped start day to the correct period (monthStartDay 31)", () => {
    // 31 clamps to 28 in Feb, so 2026-02-28 begins the February period.
    expect(periodForDate("2026-02-28", 31).key).toBe("2026-02");
    expect(periodForDate("2026-02-27", 31).key).toBe("2026-01");
    // April has 30 days: 30 April begins the April period.
    expect(periodForDate("2026-04-30", 31).key).toBe("2026-04");
    expect(periodForDate("2026-04-29", 31).key).toBe("2026-03");
  });

  it("sums to a full year (no gaps, no overlaps)", () => {
    let cursor = "2026-01";
    const seen: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const p = periodForKey(cursor, 25);
      seen.push(p.start);
      cursor = shiftMonthKey(cursor, 1);
    }
    for (let i = 0; i < 11; i += 1) {
      const p = periodForKey(shiftMonthKey("2026-01", i), 25);
      const next = periodForKey(shiftMonthKey("2026-01", i + 1), 25);
      expect(daysBetween(p.end, next.start)).toBe(1);
    }
  });

  it("uses today's period", () => {
    const today = localISODate(new Date("2026-11-24T10:00:00"));
    expect(currentPeriod(today, 1).key).toBe("2026-11");
  });
});

describe("Arabic formatting", () => {
  it("formats dates", () => {
    expect(formatArabicDate("2026-11-24")).toBe("24 نوفمبر 2026");
    expect(formatArabicDate("2026-11-24", { year: false })).toBe("24 نوفمبر");
    expect(formatArabicMonth("2026-01")).toBe("يناير 2026");
    expect(formatArabicDate("bad")).toBe("bad");
  });

  it("labels recent days", () => {
    expect(relativeDayLabel("2026-11-24", "2026-11-24")).toBe("اليوم");
    expect(relativeDayLabel("2026-11-23", "2026-11-24")).toBe("أمس");
    expect(relativeDayLabel("2026-11-21", "2026-11-24")).toBe("قبل 3 أيام");
    expect(relativeDayLabel("2026-10-01", "2026-11-24")).toBe("1 أكتوبر 2026");
  });
});
