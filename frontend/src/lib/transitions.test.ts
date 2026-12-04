import { describe, expect, it } from "vitest";
import { allMoves, canRemoveRule, findTransition, moveAllowed } from "./transitions";

const rule = (id: number, fromColumnId: number, toColumnId: number) => ({ id, fromColumnId, toColumnId });

describe("allMoves", () => {
  it("lists every move between two different columns", () => {
    expect(allMoves([1, 2, 3])).toEqual([
      [1, 2],
      [1, 3],
      [2, 1],
      [2, 3],
      [3, 1],
      [3, 2],
    ]);
  });

  it("has nothing for one column", () => {
    expect(allMoves([1])).toEqual([]);
  });
});

describe("moveAllowed", () => {
  it("allows every move while there are no rules", () => {
    expect(moveAllowed([], 1, 3)).toBe(true);
  });

  it("allows only the listed moves, one way", () => {
    const rules = [rule(10, 1, 2)];
    expect(moveAllowed(rules, 1, 2)).toBe(true);
    expect(moveAllowed(rules, 2, 1)).toBe(false);
    expect(moveAllowed(rules, 1, 3)).toBe(false);
  });

  it("always allows staying in the same column", () => {
    expect(moveAllowed([rule(10, 1, 2)], 3, 3)).toBe(true);
  });
});

describe("rules", () => {
  it("finds a rule by its two columns", () => {
    expect(findTransition([rule(10, 1, 2), rule(11, 2, 1)], 2, 1)?.id).toBe(11);
    expect(findTransition([rule(10, 1, 2)], 1, 3)).toBeUndefined();
  });

  it("keeps the last rule, because none at all would allow every move", () => {
    expect(canRemoveRule([rule(10, 1, 2)])).toBe(false);
    expect(canRemoveRule([rule(10, 1, 2), rule(11, 2, 1)])).toBe(true);
  });
});
