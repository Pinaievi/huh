import { describe, expect, it } from "vitest";
import type { AppNotification } from "../api/notifications";
import { botLink, describeNotification, minutesLeft, startCommand, unreadCount } from "./notifications";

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
  it("says the user was assigned", () => {
    const n = make({ payload: { task_id: 7, task_title: "Fix login", changed_by: 1, changes: { userId: [null, 2] } } });
    expect(describeNotification(n, 2)).toEqual({ title: "You were assigned to a task", text: "Fix login" });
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
    });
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
    expect(describeNotification(n, 2)).toEqual({ title: "A sprint finished", text: "Sprint 3 · 4 done, 2 not done" });
  });

  it("copes with a sprint without a name or counts", () => {
    const n = make({ type: "SPRINT_FINISHED", payload: { sprint_id: 3, sprint_name: null } });
    expect(describeNotification(n, 2).text).toBe("Sprint 3");
  });

  it("copes with unknown types and broken payloads", () => {
    expect(describeNotification(make({ type: null, payload: null }), 2)).toEqual({ title: "Notification", text: "" });
    expect(describeNotification(make({ payload: "oops" }), 2).title).toBe("A task was updated");
  });
});

describe("unreadCount", () => {
  it("counts items without readAt", () => {
    const items = [make({ id: 1 }), make({ id: 2, readAt: "2026-11-24T11:00:00.000Z" }), make({ id: 3 })];
    expect(unreadCount(items)).toBe(2);
    expect(unreadCount([])).toBe(0);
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
