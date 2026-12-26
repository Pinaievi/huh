import { describe, expect, it } from "vitest";
import type { AppNotification } from "../api/notifications";
import {
  botLink,
  describeNotification,
  isOwnAction,
  minutesLeft,
  notificationTarget,
  resolveBoardId,
  startCommand,
  targetPath,
  unreadCount,
} from "./notifications";
import type { BoardIndex } from "./notifications";

const make = (over: Partial<AppNotification>): AppNotification => ({
  id: 1,
  type: "TASK_CHANGED",
  payload: {},
  channel: "WEB",
  status: "PENDING",
  readAt: null,
  createdAt: "2026-11-24T10:00:00.000Z",
  updatedAt: "2026-11-24T10:00:00.000Z",
  ...over,
});

describe("describeNotification", () => {
  it("quotes a new comment on one line", () => {
    const n = make({
      type: "TASK_COMMENTED",
      payload: { task_id: 7, task_ref: "MAI-3", board_name: "Main", comment_preview: "Looks good,\n  ship it" },
    });
    expect(describeNotification(n, 2)).toEqual({
      title: "New comment",
      text: "MAI-3 · “Looks good, ship it” · Main",
      kind: "comment",
    });
  });

  it("opens the commented task", () => {
    expect(notificationTarget(make({ type: "TASK_COMMENTED", payload: { task_id: 7 } }))).toEqual({
      kind: "task",
      taskId: 7,
      boardId: null,
    });
  });

  it("says the user was assigned", () => {
    const n = make({ payload: { task_id: 7, task_title: "Fix login", changed_by: 1, changes: { userId: [null, 2] } } });
    expect(describeNotification(n, 2)).toEqual({ title: "You were assigned to a task", text: "Fix login", kind: "assigned" });
  });

  it("says the user was removed from a task", () => {
    const n = make({ payload: { task_id: 7, task_title: "Fix login", changes: { userId: [2, null] } } });
    expect(describeNotification(n, 2).title).toBe("You were removed from a task");
  });

  it("lists changed fields with readable names", () => {
    const n = make({ payload: { task_id: 7, task_title: "Fix login", changes: { columnId: [1, 2], estimateMinutes: [0, 60] } } });
    expect(describeNotification(n, 2)).toEqual({
      title: "A task was updated",
      text: "Fix login · changed: status, estimate",
      kind: "task",
    });
  });

  it("names an untitled task by its code when the server sends one", () => {
    const n = make({ payload: { task_id: 7, task_ref: "MAI-3", task_title: null, changes: { title: ["a", "b"] } } });
    expect(describeNotification(n, 2).text).toBe("MAI-3 · changed: title");
  });

  it("falls back to the task number when the title is missing", () => {
    const n = make({ payload: { task_id: 7, task_title: null, changes: { title: ["a", "b"] } } });
    expect(describeNotification(n, 2).text).toBe("Task 7 · changed: title");
  });

  it("does not claim an assignment of someone else", () => {
    const n = make({ payload: { task_id: 7, task_title: "T", changes: { userId: [null, 5] } } });
    expect(describeNotification(n, 2).title).toBe("A task was updated");
  });

  it("describes a finished sprint", () => {
    const n = make({
      type: "SPRINT_FINISHED",
      payload: { sprint_id: 3, sprint_name: "Sprint 3", done: 4, not_done: 2 },
    });
    expect(describeNotification(n, 2)).toEqual({
      title: "A sprint finished",
      text: "Sprint 3 · 4 done, 2 not done",
      kind: "sprint",
    });
  });

  it("copes with a sprint without a name or counts", () => {
    const n = make({ type: "SPRINT_FINISHED", payload: { sprint_id: 3, sprint_name: null } });
    expect(describeNotification(n, 2).text).toBe("Sprint 3");
  });

  it("copes with unknown types and broken payloads", () => {
    expect(describeNotification(make({ type: null, payload: null }), 2)).toEqual({
      title: "Notification",
      text: "",
      kind: "other",
    });
    expect(describeNotification(make({ payload: "oops" }), 2).title).toBe("A task was updated");
  });

  it("adds the board name when the backend sends one", () => {
    const n = make({ payload: { task_id: 7, task_title: "Fix login", board_name: "Main", changes: { userId: [null, 2] } } });
    expect(describeNotification(n, 2).text).toBe("Fix login · Main");
    const sprint = make({ type: "SPRINT_FINISHED", payload: { sprint_id: 3, sprint_name: "S3", done: 1, not_done: 0, board_name: "Main" } });
    expect(describeNotification(sprint, 2).text).toBe("S3 · 1 done, 0 not done · Main");
  });

  it("describes a task that is due soon", () => {
    const n = make({
      type: "TASK_DEADLINE_SOON",
      payload: { task_id: 7, task_title: "Fix login", board_name: "Main", deadline: "2026-11-25T12:00:00.000Z" },
    });
    const described = describeNotification(n, 2);
    expect(described.title).toBe("A task is due soon");
    expect(described.kind).toBe("deadline");
    expect(described.text).toMatch(/^Fix login · due Nov 2[45], \d\d:\d\d · Main$/);
  });

  it("describes an overdue task, with or without a date", () => {
    const withDate = describeNotification(
      make({ type: "TASK_OVERDUE", payload: { task_id: 7, task_title: "Fix login", deadline: "2026-11-20T09:00:00.000Z" } }),
      2,
    );
    expect(withDate.title).toBe("A task is overdue");
    expect(withDate.kind).toBe("overdue");
    expect(withDate.text).toMatch(/^Fix login · was due Nov 20, \d\d:\d\d$/);

    const bare = describeNotification(make({ type: "TASK_OVERDUE", payload: { task_id: 7 } }), 2);
    expect(bare.text).toBe("Task 7");
  });
});

describe("new tasks and ending sprints", () => {
  it("says a task was created, not updated", () => {
    const n = make({
      payload: { task_id: 7, task_title: "Fix login", changed_by: 1, changes: { title: [null, "Fix login"], columnId: [null, 3] } },
    });
    expect(describeNotification(n, 2)).toEqual({ title: "A task was created", text: "Fix login", kind: "task" });
  });

  it("does not list the completion time next to the status", () => {
    const n = make({
      payload: { task_id: 7, task_title: "T", changes: { columnId: [1, 2], completedAt: [null, "2026-12-01T10:00:00.000Z"] } },
    });
    expect(describeNotification(n, 2).text).toBe("T · changed: status");
  });

  it("describes a sprint that is ending, with the calendar day it ends on", () => {
    const n = make({
      type: "SPRINT_ENDING_SOON",
      payload: { board_id: 4, board_name: "Main", sprint_id: 3, sprint_name: "S3", end_date: "2026-12-02T00:00:00.000Z" },
    });
    expect(describeNotification(n, 2)).toEqual({ title: "A sprint is ending", text: "S3 · ends Dec 2 · Main", kind: "sprint" });
    expect(notificationTarget(n)).toEqual({ kind: "sprint", sprintId: 3, boardId: 4 });
  });

  it("copes with an ending sprint without a name or date", () => {
    const n = make({ type: "SPRINT_ENDING_SOON", payload: { sprint_id: 3, sprint_name: null } });
    expect(describeNotification(n, 2).text).toBe("Sprint 3");
  });
});

describe("isOwnAction", () => {
  it("is true only when the author of the change is the reader", () => {
    const n = make({ payload: { changed_by: 2, changes: { userId: [null, 2] } } });
    expect(isOwnAction(n, 2)).toBe(true);
    expect(isOwnAction(n, 3)).toBe(false);
    expect(isOwnAction(n, null)).toBe(false);
  });

  it("is false for notifications without an author", () => {
    expect(isOwnAction(make({ type: "SPRINT_FINISHED", payload: { sprint_id: 1 } }), 2)).toBe(false);
    expect(isOwnAction(make({ payload: null }), 2)).toBe(false);
  });
});

describe("unreadCount", () => {
  it("counts items without readAt", () => {
    const items = [make({ id: 1 }), make({ id: 2, readAt: "2026-11-24T11:00:00.000Z" }), make({ id: 3 })];
    expect(unreadCount(items)).toBe(2);
    expect(unreadCount([])).toBe(0);
  });
});

describe("where a notification leads", () => {
  const index: BoardIndex = { tasks: new Map([[7, 11]]), sprints: new Map([[3, 12]]) };

  it("points task notifications at the task and sprint ones at the sprint", () => {
    expect(notificationTarget(make({ payload: { task_id: 7 } }))).toEqual({ kind: "task", taskId: 7, boardId: null });
    expect(notificationTarget(make({ type: "SPRINT_FINISHED", payload: { sprint_id: 3 } }))).toEqual({
      kind: "sprint",
      sprintId: 3,
      boardId: null,
    });
    expect(notificationTarget(make({ type: "TASK_OVERDUE", payload: { task_id: 7 } }))?.kind).toBe("task");
  });

  it("has nothing to open without an id", () => {
    expect(notificationTarget(make({ payload: {} }))).toBeNull();
    expect(notificationTarget(make({ payload: null }))).toBeNull();
    expect(notificationTarget(make({ payload: { task_id: "7" } }))).toBeNull();
    expect(notificationTarget(make({ type: "SPRINT_FINISHED", payload: { task_id: 7 } }))).toBeNull();
  });

  it("looks the board up by task or sprint id", () => {
    const task = notificationTarget(make({ payload: { task_id: 7 } }));
    const sprint = notificationTarget(make({ type: "SPRINT_FINISHED", payload: { sprint_id: 3 } }));
    expect(task && resolveBoardId(task, index)).toBe(11);
    expect(sprint && resolveBoardId(sprint, index)).toBe(12);
  });

  it("returns null for a task that is not in the index (deleted)", () => {
    const task = notificationTarget(make({ payload: { task_id: 99 } }));
    expect(task && resolveBoardId(task, index)).toBeNull();
  });

  it("prefers board_id from the payload over the lookup", () => {
    const task = notificationTarget(make({ payload: { task_id: 7, board_id: 40 } }));
    expect(task && resolveBoardId(task, index)).toBe(40);
    expect(task && resolveBoardId(task, { tasks: new Map(), sprints: new Map() })).toBe(40);
  });

  it("builds the page to open", () => {
    expect(targetPath({ kind: "task", taskId: 7, boardId: null }, 11)).toBe("/boards/11/list?task=7");
    expect(targetPath({ kind: "sprint", sprintId: 3, boardId: null }, 12)).toBe("/boards/12/sprints");
  });
});

describe("telegram helpers", () => {
  it("rounds the remaining minutes up and stops at zero", () => {
    const now = Date.parse("2026-11-24T10:00:00.000Z");
    expect(minutesLeft("2026-11-24T10:59:10.000Z", now)).toBe(60);
    expect(minutesLeft("2026-11-24T10:00:30.000Z", now)).toBe(1);
    expect(minutesLeft("2026-11-24T09:00:00.000Z", now)).toBe(0);
    expect(minutesLeft("not a date", now)).toBe(0);
  });

  it("builds the start command", () => {
    expect(startCommand("abc_-1")).toBe("/start abc_-1");
  });

  it("builds a bot link only for a valid bot name", () => {
    expect(botLink("synchro_bot", "abc")).toBe("https://t.me/synchro_bot?start=abc");
    expect(botLink("@synchro_bot", "abc")).toBe("https://t.me/synchro_bot?start=abc");
    expect(botLink(undefined, "abc")).toBeNull();
    expect(botLink("", "abc")).toBeNull();
    expect(botLink("a b", "abc")).toBeNull();
  });
});
