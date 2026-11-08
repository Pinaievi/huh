import { describe, expect, it } from "vitest";
import { reposition } from "./reposition";

function simulate(ids: number[]) {
  const order = [...ids];
  const calls: [number, number][] = [];
  const patch = async (id: number, position: number) => {
    calls.push([id, position]);
    if (position === 0 && order.indexOf(id) > 0) {
      throw new Error("unique constraint (the backend cannot move an item to position 0)");
    }
    order.splice(order.indexOf(id), 1);
    order.splice(Math.min(position, order.length), 0, id);
  };
  return { order, calls, patch };
}

const items = (ids: number[]) => ids.map((id) => ({ id }));

describe("reposition", () => {
  it("moves to the top of a list of two with a single request that never targets position 0", async () => {
    const { order, calls, patch } = simulate([1, 2]);

    await reposition(items([1, 2]), 2, 0, patch);

    expect(order).toEqual([2, 1]);
    expect(calls).toEqual([[1, 1]]);
  });

  it("moves an item from deep in the list to the top", async () => {
    const { order, patch } = simulate([1, 2, 3, 4]);

    await reposition(items([1, 2, 3, 4]), 4, 0, patch);

    expect(order).toEqual([4, 1, 2, 3]);
  });

  it("uses the plain request for other positions", async () => {
    const { order, calls, patch } = simulate([1, 2, 3]);

    await reposition(items([1, 2, 3]), 3, 1, patch);

    expect(order).toEqual([1, 3, 2]);
    expect(calls).toEqual([[3, 1]]);
  });

  it("does not touch an item that is already first", async () => {
    const { order, calls, patch } = simulate([1, 2, 3]);

    await reposition(items([1, 2, 3]), 1, 0, patch);

    expect(order).toEqual([1, 2, 3]);
    expect(calls).toEqual([[1, 0]]);
  });

  it("passes failures through", async () => {
    const failing = async () => {
      throw new Error("boom");
    };

    await expect(reposition(items([1, 2, 3]), 3, 2, failing)).rejects.toThrow("boom");
  });
});
