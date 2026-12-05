import { describe, expect, it } from "vitest";
import { matchesTask, referencedTasks, taskRef } from "./taskRef";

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

describe("referencedTasks", () => {
  const tasks = [
    { id: 10, issueNumber: 3 },
    { id: 11, issueNumber: 12 },
    { id: 12, issueNumber: 1 },
  ];

  it("finds the tasks a message names, in order, once each", () => {
    expect(referencedTasks("MAI-12 fix login, see mai-3 and MAI-12", "MAI", tasks).map((t) => t.id)).toEqual([11, 10]);
  });

  it("needs whole codes of this board", () => {
    expect(referencedTasks("XMAI-3 MAI-31 MAI-1x ABC-3", "MAI", tasks)).toEqual([]);
  });

  it("skips numbers with no task and messages without codes", () => {
    expect(referencedTasks("MAI-99", "MAI", tasks)).toEqual([]);
    expect(referencedTasks(null, "MAI", tasks)).toEqual([]);
    expect(referencedTasks("MAI-3", undefined, tasks)).toEqual([]);
  });
});
