import { describe, expect, it } from "vitest";
import {
  allMoves,
  canRemoveRule,
  findTransition,
  moveAllowed,
  neighbourMoves,
  planMoves,
  sortedRules,
  workflowLayout,
} from "./transitions";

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

describe("neighbourMoves", () => {
  it("allows only the next and the previous column", () => {
    expect(neighbourMoves([1, 2, 3])).toEqual([
      [1, 2],
      [2, 1],
      [2, 3],
      [3, 2],
    ]);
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

  it("plans only the difference to the wanted moves", () => {
    const plan = planMoves([rule(10, 1, 2), rule(11, 1, 3)], [
      [1, 2],
      [2, 1],
    ]);
    expect(plan.create).toEqual([[2, 1]]);
    expect(plan.remove.map((r) => r.id)).toEqual([11]);
  });

  it("sorts rules in board order, not in the order they were made", () => {
    const sorted = sortedRules([rule(1, 3, 1), rule(2, 1, 3), rule(3, 1, 2)], [1, 2, 3]);
    expect(sorted.map((r) => r.id)).toEqual([3, 2, 1]);
  });
});

describe("workflowLayout", () => {
  const startX = (path: string) => Number(path.split(" ")[1]);

  it("draws forward moves above the columns and backward ones below", () => {
    const layout = workflowLayout([1, 2], [rule(10, 1, 2), rule(11, 2, 1)]);
    expect(layout.arrows.map((arrow) => arrow.above)).toEqual([true, false]);
    const y = layout.nodes[0]?.y ?? 0;
    expect(y).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(y + 44);
  });

  it("keeps the arc to a farther column outside the nearer one", () => {
    const layout = workflowLayout([1, 2, 3], [rule(10, 1, 2), rule(11, 1, 3)]);
    const near = layout.arrows.find((a) => a.rule.id === 10)!;
    const far = layout.arrows.find((a) => a.rule.id === 11)!;
    expect(startX(far.path)).toBeLessThan(startX(near.path));
  });

  it("skips rules whose column is gone", () => {
    expect(workflowLayout([1, 2], [rule(10, 1, 9)]).arrows).toEqual([]);
  });

  it("is wide enough for every column", () => {
    const layout = workflowLayout([1, 2, 3], []);
    expect(layout.width).toBeGreaterThanOrEqual((layout.nodes[2]?.x ?? Infinity) + 140);
  });
});
