import { describe, expect, it } from "vitest";
import { moveTask, sortedByPosition } from "./moveTask";

const task = (id: number, columnId: number, position: number) => ({ id, columnId, position });

const board = () => [
  task(1, 10, 0),
  task(2, 10, 1),
  task(3, 10, 2),
  task(4, 20, 0),
  task(5, 20, 1),
];

const layout = (tasks: ReturnType<typeof board>, columnId: number) =>
  sortedByPosition(tasks, columnId).map((t) => `${t.id}@${t.position}`);

describe("moveTask", () => {
  it("moves a task to another column at a given position and renumbers both columns", () => {
    const result = moveTask(board(), 2, 20, 1);

    expect(layout(result, 10)).toEqual(["1@0", "3@1"]);
    expect(layout(result, 20)).toEqual(["4@0", "2@1", "5@2"]);
  });

  it("moves to the start of another column", () => {
    const result = moveTask(board(), 3, 20, 0);

    expect(layout(result, 20)).toEqual(["3@0", "4@1", "5@2"]);
    expect(layout(result, 10)).toEqual(["1@0", "2@1"]);
  });

  it("appends when the position is past the end", () => {
    const result = moveTask(board(), 1, 20, 99);

    expect(layout(result, 20)).toEqual(["4@0", "5@1", "1@2"]);
  });

  it("clamps negative positions to the start", () => {
    const result = moveTask(board(), 1, 20, -5);

    expect(layout(result, 20)).toEqual(["1@0", "4@1", "5@2"]);
  });

  it("moves into an empty column", () => {
    const result = moveTask(board(), 4, 30, 0);

    expect(layout(result, 30)).toEqual(["4@0"]);
    expect(layout(result, 20)).toEqual(["5@0"]);
  });

  it("reorders within a column, moving down", () => {
    const result = moveTask(board(), 1, 10, 2);

    expect(layout(result, 10)).toEqual(["2@0", "3@1", "1@2"]);
  });

  it("reorders within a column, moving up", () => {
    const result = moveTask(board(), 3, 10, 0);

    expect(layout(result, 10)).toEqual(["3@0", "1@1", "2@2"]);
  });

  it("leaves other columns and the input untouched", () => {
    const input = board();
    const snapshot = JSON.stringify(input);

    const result = moveTask(input, 1, 10, 2);

    expect(layout(result, 20)).toEqual(["4@0", "5@1"]);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("ignores an unknown task", () => {
    const input = board();

    expect(moveTask(input, 999, 10, 0)).toBe(input);
  });

  it("repairs gaps in positions", () => {
    const gappy = [task(1, 10, 0), task(2, 10, 5), task(3, 10, 9)];

    const result = moveTask(gappy, 3, 10, 0);

    expect(layout(result, 10)).toEqual(["3@0", "1@1", "2@2"]);
  });
});
