import { describe, expect, it } from "vitest";
import { columnTone, userTone } from "./tone";

describe("tones", () => {
  it("gives the default columns their own fixed colours", () => {
    expect(columnTone({ id: 1, kind: "BACKLOG" })).toBe("#8aa4ff");
    expect(columnTone({ id: 2, kind: "IN_PROGRESS" })).toBe("#08f0ff");
    expect(columnTone({ id: 3, kind: "DONE" })).toBe("#5ee6a8");
  });

  it("cycles custom columns through the palette by id", () => {
    const first = columnTone({ id: 6, kind: "CUSTOM" });
    expect(columnTone({ id: 12, kind: "CUSTOM" })).toBe(first);
    expect(columnTone({ id: 7, kind: "CUSTOM" })).not.toBe(first);
  });

  it("keeps a user colour stable", () => {
    expect(userTone(5)).toBe(userTone(5));
    expect(userTone(1)).not.toBe(userTone(2));
  });
});
