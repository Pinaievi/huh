import { describe, expect, it } from "vitest";
import { countCards, moveCard, moveColumn } from "./previewBoard";
import type { PreviewColumn } from "./previewBoard";

const card = (id: string) => ({ id, title: id, who: null, tone: "" });

const board = (): PreviewColumn[] => [
  { id: "a", name: "A", tone: "", cards: [card("a1"), card("a2"), card("a3")] },
  { id: "b", name: "B", tone: "", cards: [card("b1")] },
  { id: "c", name: "C", tone: "", cards: [] },
];

const layout = (columns: PreviewColumn[]) =>
  columns.map((column) => `${column.id}:${column.cards.map((item) => item.id).join(",")}`).join(" | ");

describe("moveCard", () => {
  it("moves a card within its column", () => {
    expect(layout(moveCard(board(), "a3", "a", 0))).toBe("a:a3,a1,a2 | b:b1 | c:");
    expect(layout(moveCard(board(), "a1", "a", 2))).toBe("a:a2,a3,a1 | b:b1 | c:");
  });

  it("moves a card to another column at a given place", () => {
    expect(layout(moveCard(board(), "a2", "b", 0))).toBe("a:a1,a3 | b:a2,b1 | c:");
    expect(layout(moveCard(board(), "a2", "b", 1))).toBe("a:a1,a3 | b:b1,a2 | c:");
  });

  it("moves a card into an empty column", () => {
    expect(layout(moveCard(board(), "b1", "c", 0))).toBe("a:a1,a2,a3 | b: | c:b1");
  });

  it("clamps the index", () => {
    expect(layout(moveCard(board(), "a1", "b", 99))).toBe("a:a2,a3 | b:b1,a1 | c:");
    expect(layout(moveCard(board(), "a1", "b", -5))).toBe("a:a2,a3 | b:a1,b1 | c:");
  });

  it("ignores unknown cards and columns", () => {
    const start = board();
    expect(moveCard(start, "nope", "b", 0)).toBe(start);
    expect(moveCard(start, "a1", "nope", 0)).toBe(start);
  });

  it("does not mutate its input", () => {
    const start = board();
    moveCard(start, "a1", "b", 0);
    expect(layout(start)).toBe("a:a1,a2,a3 | b:b1 | c:");
  });
});

describe("moveColumn", () => {
  const order = (columns: PreviewColumn[]) => columns.map((column) => column.id).join("");

  it("reorders columns", () => {
    expect(order(moveColumn(board(), "a", 2))).toBe("bca");
    expect(order(moveColumn(board(), "c", 0))).toBe("cab");
    expect(order(moveColumn(board(), "b", 99))).toBe("acb");
  });

  it("keeps the cards with their column", () => {
    expect(layout(moveColumn(board(), "a", 1))).toBe("b:b1 | a:a1,a2,a3 | c:");
  });

  it("returns the same board when nothing moves", () => {
    const start = board();
    expect(moveColumn(start, "b", 1)).toBe(start);
    expect(moveColumn(start, "nope", 0)).toBe(start);
  });
});

describe("countCards", () => {
  it("counts all cards or one column", () => {
    expect(countCards(board())).toBe(4);
    expect(countCards(board(), "a")).toBe(3);
    expect(countCards(board(), "c")).toBe(0);
  });
});
