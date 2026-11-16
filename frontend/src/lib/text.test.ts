import { describe, expect, it } from "vitest";
import { boardLabel, countOf } from "./text";

describe("countOf", () => {
  it("pluralises", () => {
    expect(countOf(0, "task")).toBe("0 tasks");
    expect(countOf(1, "task")).toBe("1 task");
    expect(countOf(12, "member")).toBe("12 members");
  });
});

describe("boardLabel", () => {
  it("uses the name or falls back to the id", () => {
    expect(boardLabel({ id: 4, name: "Synchro" })).toBe("Synchro");
    expect(boardLabel({ id: 4, name: null })).toBe("Board 4");
    expect(boardLabel({ id: 4, name: "  " })).toBe("Board 4");
  });
});
