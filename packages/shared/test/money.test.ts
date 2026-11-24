import { describe, expect, it } from "vitest";
import {
  addMinor,
  formatMinor,
  formatPercent,
  MAX_AMOUNT_MINOR,
  parseAmountToMinor,
  ratioPercent,
  subMinor,
  sumMinor,
  toLatinDigits,
  toMajorString,
  formatPercent as fp,
} from "../src/money";

describe("toLatinDigits", () => {
  it("converts Arabic-Indic and extended digits", () => {
    expect(toLatinDigits("١٢٣٤٥٦٧٨٩٠")).toBe("1234567890");
    expect(toLatinDigits("۱۲۳")).toBe("123");
    expect(toLatinDigits("abc")).toBe("abc");
  });
});

describe("parseAmountToMinor", () => {
  it("parses plain integers with a 3-digit currency", () => {
    expect(parseAmountToMinor("1", 3)).toBe(1000);
    expect(parseAmountToMinor("1250", 3)).toBe(1_250_000);
  });

  it("parses fractions and pads to the currency exponent", () => {
    expect(parseAmountToMinor("12.5", 3)).toBe(12_500);
    expect(parseAmountToMinor("12.345", 3)).toBe(12_345);
    expect(parseAmountToMinor("0.001", 3)).toBe(1);
    expect(parseAmountToMinor("1.5", 2)).toBe(150);
  });

  it("handles zero-exponent currencies", () => {
    expect(parseAmountToMinor("500", 0)).toBe(500);
    expect(parseAmountToMinor("500.1", 0)).toBeNull();
  });

  it("accepts Arabic digits, the Arabic decimal separator and grouping", () => {
    expect(parseAmountToMinor("١٢٣", 2)).toBe(12_300);
    expect(parseAmountToMinor("12٫75", 2)).toBe(1275);
    expect(parseAmountToMinor("1,250.500", 3)).toBe(1_250_500);
    expect(parseAmountToMinor(" 12.000 ", 3)).toBe(12_000);
    expect(parseAmountToMinor("\u061c12.000", 3)).toBe(12_000);
  });

  it("rejects invalid, negative, zero and over-precise input", () => {
    expect(parseAmountToMinor("", 3)).toBeNull();
    expect(parseAmountToMinor("abc", 3)).toBeNull();
    expect(parseAmountToMinor("-5", 3)).toBeNull();
    expect(parseAmountToMinor("0", 3)).toBeNull();
    expect(parseAmountToMinor("0.000", 3)).toBeNull();
    expect(parseAmountToMinor("12.3456", 3)).toBeNull();
    expect(parseAmountToMinor(".", 3)).toBeNull();
    expect(parseAmountToMinor("1.2.3", 3)).toBeNull();
    expect(parseAmountToMinor("12,3", 3)).toBe(123_000); // grouping stripped -> 123.000
  });

  it("allows zero explicitly when asked", () => {
    expect(parseAmountToMinor("0", 3, { allowZero: true })).toBe(0);
  });

  it("caps the amount at the documented maximum", () => {
    expect(parseAmountToMinor("999999999999", 3)).toBe(999_999_999_999_000);
    expect(parseAmountToMinor("1000000000000", 3)).toBeNull(); // 13 digits
  });
});

describe("toMajorString / formatMinor", () => {
  it("renders exact decimal strings without float drift", () => {
    expect(toMajorString(1250, 3)).toBe("1.250");
    expect(toMajorString(1000, 3)).toBe("1.000");
    expect(toMajorString(1, 3)).toBe("0.001");
    expect(toMajorString(0, 3)).toBe("0.000");
    expect(toMajorString(-1500, 2)).toBe("-15.00");
    expect(toMajorString(500, 0)).toBe("500");
  });

  it("groups thousands correctly", () => {
    expect(formatMinor(1_234_567, 3)).toBe("1,234.567");
    expect(formatMinor(100_000_000, 2)).toBe("1,000,000.00");
    expect(formatMinor(999, 0)).toBe("999");
    expect(formatMinor(1234, 0)).toBe("1,234");
    expect(formatMinor(1_234_567, 3, { groupSeparator: "\u066c" })).toBe("1٬234.567");
  });

  it("supports explicit signs", () => {
    expect(formatMinor(-12_500, 3, { showPlus: true })).toBe("-12.500");
    expect(formatMinor(12_500, 3, { showPlus: true })).toBe("+12.500");
  });

  it("rejects non-integer input", () => {
    expect(() => formatMinor(1.5, 2)).toThrow();
    expect(() => toMajorString(Number.NaN, 2)).toThrow();
  });
});

describe("sumMinor / addMinor / subMinor", () => {
  it("sums exactly", () => {
    expect(sumMinor([1, 2, 3])).toBe(6);
    expect(sumMinor([])).toBe(0);
    // the classic float failure: 0.1 + 0.2
    const tenth = parseAmountToMinor("0.1", 3)!;
    const fifth = parseAmountToMinor("0.2", 3)!;
    expect(sumMinor([tenth, fifth, tenth])).toBe(400);
  });

  it("guards overflow", () => {
    expect(() => addMinor(MAX_AMOUNT_MINOR, MAX_AMOUNT_MINOR * 20)).toThrow();
    expect(subMinor(5, 8)).toBe(-3);
  });
});

describe("ratioPercent / formatPercent", () => {
  it("returns null for a zero denominator", () => {
    expect(ratioPercent(5, 0)).toBeNull();
  });

  it("computes one-decimal ratios", () => {
    expect(ratioPercent(0, 100)).toBe(0);
    expect(ratioPercent(50, 200)).toBe(25);
    expect(ratioPercent(1, 3)).toBe(33.3);
    expect(ratioPercent(2, 3)).toBe(66.7);
  });

  it("formats percentages", () => {
    expect(fp(33.333333, 1)).toBe("33.3%");
    expect(formatPercent(66.666, 0)).toBe("67%");
  });
});
