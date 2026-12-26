import { describe, expect, it } from "vitest";
import { deadlineState, formatDeadline, fromDeadlineInputs, toDeadlineInputs } from "./deadline";

const now = new Date(2026, 11, 1, 12, 0).getTime();
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();

describe("deadlineState", () => {
  it("tells overdue, soon and later apart", () => {
    expect(deadlineState(at(1, 11), null, now)).toBe("overdue");
    expect(deadlineState(at(2, 11), null, now)).toBe("soon");
    expect(deadlineState(at(3, 11), null, now)).toBe("later");
  });

  it("never calls a finished task overdue", () => {
    expect(deadlineState(at(1, 11), at(1, 10), now)).toBe("done");
  });

  it("has no state without a usable deadline", () => {
    expect(deadlineState(null, null, now)).toBeNull();
    expect(deadlineState("not a date", null, now)).toBeNull();
  });
});

describe("formatDeadline", () => {
  it("shows the local day and time", () => {
    expect(formatDeadline(at(5, 18), now)).toBe("Dec 5, 18:00");
  });

  it("adds the year when it differs", () => {
    expect(formatDeadline(new Date(2027, 0, 5, 9, 30).toISOString(), now)).toBe("Jan 5, 2027, 09:30");
  });

  it("shows a dash without a deadline", () => {
    expect(formatDeadline(null, now)).toBe("—");
  });
});

describe("deadline fields", () => {
  it("round-trips a stored deadline", () => {
    const stored = new Date(2026, 11, 5, 18, 45).toISOString();
    expect(toDeadlineInputs(stored)).toEqual({ date: "2026-12-05", time: "18:45" });
    expect(fromDeadlineInputs("2026-12-05", "18:45")).toBe(stored);
  });

  it("uses the end of the day when no time is given", () => {
    expect(fromDeadlineInputs("2026-12-05", "")).toBe(new Date(2026, 11, 5, 23, 59).toISOString());
  });

  it("clears with empty fields and refuses a time without a date", () => {
    expect(fromDeadlineInputs("", "")).toBeNull();
    expect(fromDeadlineInputs("", "10:00")).toBeUndefined();
    expect(toDeadlineInputs(null)).toEqual({ date: "", time: "" });
  });
});
