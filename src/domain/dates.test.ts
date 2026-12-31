import { describe, expect, it } from "vitest";
import {
  addDays,
  diffDays,
  enumerateDates,
  isValidDateString,
  mondayOfWeek,
  msUntilNextLocalMidnight,
  sundayOfWeek,
  toLocalDateString,
  weekdayMondayFirst,
} from "./dates";

describe("calendar date helpers", () => {
  it("validates real calendar days including leap years", () => {
    expect(isValidDateString("2024-02-29")).toBe(true);
    expect(isValidDateString("2025-02-29")).toBe(false);
    expect(isValidDateString("1900-02-29")).toBe(false);
    expect(isValidDateString("2000-02-29")).toBe(true);
    expect(isValidDateString("2026-02-30")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("2026-00-10")).toBe(false);
    expect(isValidDateString("2026-4-1")).toBe(false);
    expect(isValidDateString("")).toBe(false);
  });

  it("adds and diffs days across months, years and leap days", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2024-02-28", 2)).toBe("2024-03-01");
    expect(addDays("2025-02-28", 1)).toBe("2025-03-01");
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2027-01-01", -365)).toBe("2026-01-01");
    expect(diffDays("2026-12-30", "2027-01-02")).toBe(3);
    expect(diffDays("2027-01-02", "2026-12-30")).toBe(-3);
    expect(diffDays("2024-02-28", "2024-03-01")).toBe(2);
  });

  it("truncates local Date objects to the local calendar day, not UTC", () => {
    expect(toLocalDateString(new Date(2026, 11, 30, 0, 0, 1))).toBe("2026-12-30");
    expect(toLocalDateString(new Date(2026, 11, 30, 23, 59, 59))).toBe("2026-12-30");
    expect(toLocalDateString(new Date(2027, 0, 1, 0, 0, 0))).toBe("2027-01-01");
  });

  it("computes Monday–Sunday weeks with Monday = 0", () => {
    // 2026-12-28 is a Monday, 2026-12-30 a Wednesday, 2027-01-03 a Sunday.
    expect(weekdayMondayFirst("2026-12-28")).toBe(0);
    expect(weekdayMondayFirst("2026-12-30")).toBe(2);
    expect(weekdayMondayFirst("2027-01-03")).toBe(6);
    expect(mondayOfWeek("2026-12-30")).toBe("2026-12-28");
    expect(sundayOfWeek("2026-12-30")).toBe("2027-01-03");
    expect(mondayOfWeek("2027-01-03")).toBe("2026-12-28");
    expect(sundayOfWeek("2026-12-28")).toBe("2027-01-03");
    expect(sundayOfWeek("2027-01-04")).toBe("2027-01-10");
  });

  it("enumerates inclusive ranges and handles empty/invalid ranges", () => {
    expect(enumerateDates("2026-12-30", "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(enumerateDates("2026-12-30", "2026-12-30")).toEqual(["2026-12-30"]);
    expect(enumerateDates("2026-12-31", "2026-12-30")).toEqual([]);
    expect(enumerateDates("bad", "2026-12-30")).toEqual([]);
  });

  it("measures time until the next local midnight", () => {
    const now = new Date(2026, 11, 30, 23, 59, 30, 0);
    expect(msUntilNextLocalMidnight(now)).toBe(30_000);
  });
});
