import { describe, expect, it } from "vitest";
import { formatEstimate, hoursInputToMinutes, minutesToHoursInput } from "./estimate";

describe("formatEstimate", () => {
  it("shows a dash when there is no estimate", () => {
    expect(formatEstimate(null)).toBe("—");
  });

  it("shows minutes below an hour", () => {
    expect(formatEstimate(0)).toBe("0 min");
    expect(formatEstimate(45)).toBe("45 min");
  });

  it("shows whole hours", () => {
    expect(formatEstimate(60)).toBe("1 h");
    expect(formatEstimate(360)).toBe("6 h");
  });

  it("shows hours and minutes", () => {
    expect(formatEstimate(90)).toBe("1 h 30 min");
    expect(formatEstimate(125)).toBe("2 h 5 min");
  });
});

describe("hoursInputToMinutes", () => {
  it("turns an empty field into no estimate", () => {
    expect(hoursInputToMinutes("")).toBeNull();
    expect(hoursInputToMinutes("   ")).toBeNull();
  });

  it("converts hours to minutes", () => {
    expect(hoursInputToMinutes("6")).toBe(360);
    expect(hoursInputToMinutes("1.5")).toBe(90);
    expect(hoursInputToMinutes("0")).toBe(0);
  });

  it("accepts a decimal comma", () => {
    expect(hoursInputToMinutes("2,25")).toBe(135);
  });

  it("rejects negative numbers and text", () => {
    expect(hoursInputToMinutes("-1")).toBeUndefined();
    expect(hoursInputToMinutes("abc")).toBeUndefined();
  });
});

describe("minutesToHoursInput", () => {
  it("round-trips with hoursInputToMinutes", () => {
    for (const minutes of [0, 15, 45, 60, 90, 360]) {
      expect(hoursInputToMinutes(minutesToHoursInput(minutes))).toBe(minutes);
    }
  });

  it("is empty when there is no estimate", () => {
    expect(minutesToHoursInput(null)).toBe("");
  });
});
