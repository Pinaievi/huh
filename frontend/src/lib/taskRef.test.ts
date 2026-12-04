import { describe, expect, it } from "vitest";
import { matchesTask, taskRef } from "./taskRef";

describe("taskRef", () => {
  it("joins the board code and the task number", () => {
    expect(taskRef("MAI", { id: 40, issueNumber: 3 })).toBe("MAI-3");
  });

  it("falls back to the id without a code or number", () => {
    expect(taskRef(undefined, { id: 40, issueNumber: 3 })).toBe("#40");
    expect(taskRef("MAI", { id: 40 })).toBe("#40");
  });
});

describe("matchesTask", () => {
  const task = { id: 40, issueNumber: 3, title: "Fix login" };

  it("finds a task by title or by its whole code, in any case", () => {
    expect(matchesTask(task, "MAI", "login")).toBe(true);
    expect(matchesTask(task, "MAI", "mai-3")).toBe(true);
    expect(matchesTask(task, "MAI", "MAI-3 ")).toBe(true);
  });

  it("does not match another number that starts the same", () => {
    expect(matchesTask(task, "MAI", "mai-31")).toBe(false);
    expect(matchesTask({ ...task, issueNumber: 31 }, "MAI", "mai-3")).toBe(false);
  });
});
