import { describe, expect, it } from "vitest";
import type { Sprint } from "../api/sprints";
import type { Column, Task } from "../api/tasks";
import { formatHours } from "./estimate";
import {
  activeSprint,
  addDays,
  barHeight,
  chartLabel,
  daysLeft,
  deadlineLabel,
  sprintEndNotice,
  timeLeftLabel,
  endForWeeks,
  formatDateRange,
  formatDay,
  fromDateInput,
  nearestDeadline,
  pickerOrder,
  resultLabel,
  sortNewestFirst,
  sortOldestFirst,
  sprintFolders, tasksWithoutSprint,
  sprintOptionLabel,
  sprintStats,
  sprintWeeks,
  toDateInput,
  weeksLabel,
} from "./sprints";

const columns: Column[] = [
  { id: 1, name: "Backlog", kind: "BACKLOG", position: 0 },
  { id: 2, name: "In progress", kind: "IN_PROGRESS", position: 1 },
  { id: 3, name: "Done", kind: "DONE", position: 2 },
  { id: 4, name: "Review", kind: "CUSTOM", position: 3 },
];

const task = (
  id: number,
  columnId: number,
  sprintId: number | null,
  estimateMinutes: number | null,
  spentMinutes = 0,
): Task => ({
  id,
  columnId,
  creatorId: 1,
  sprintId,
  title: `T${id}`,
  description: null,
  estimateMinutes,
  spentMinutes,
  createdAt: "2026-11-01T00:00:00.000Z",
  completedAt: null,
  deadline: null,
  issueNumber: 1,
  position: id,
  assignees: [],
});

describe("dates", () => {
  it("formats ranges", () => {
    expect(formatDateRange("2026-11-02T00:00:00.000Z", "2026-11-15T00:00:00.000Z")).toBe("Nov 2 – Nov 15");
    expect(formatDateRange("2026-11-02T00:00:00.000Z", null)).toBe("From Nov 2");
    expect(formatDateRange(null, "2026-11-15T00:00:00.000Z")).toBe("Until Nov 15");
    expect(formatDateRange(null, null)).toBe("No dates");
  });

  it("converts between the date input and the server format", () => {
    expect(fromDateInput("2026-11-02")).toBe("2026-11-02T00:00:00.000Z");
    expect(fromDateInput("")).toBeNull();
    expect(toDateInput("2026-11-02T00:00:00.000Z")).toBe("2026-11-02");
    expect(toDateInput(null)).toBe("");
  });

  it("counts the days left and never goes below zero", () => {
    expect(daysLeft("2026-11-15T00:00:00.000Z", "2026-11-08")).toBe(7);
    expect(daysLeft("2026-11-15T00:00:00.000Z", "2026-11-15")).toBe(0);
    expect(daysLeft("2026-11-15T00:00:00.000Z", "2026-12-01")).toBe(0);
    expect(daysLeft(null, "2026-11-08")).toBeNull();
  });
});

describe("sprintStats", () => {
  it("counts only the tasks of the sprint and groups them by column kind", () => {
    const tasks = [
      task(1, 3, 7, 120),
      task(2, 2, 7, 60),
      task(3, 1, 7, null),
      task(4, 4, 7, 30),
      task(5, 3, 8, 600),
      task(6, 3, null, 600),
    ];
    expect(sprintStats(7, tasks, columns)).toEqual({
      total: 4,
      done: 1,
      inProgress: 1,
      todo: 2,
      plannedMinutes: 210,
      doneMinutes: 120,
      spentMinutes: 0,
    });
  });

  it("sums the spent time", () => {
    const stats = sprintStats(7, [task(1, 3, 7, 60, 45), task(2, 3, 7, 60, 30)], columns);
    expect(stats.spentMinutes).toBe(75);
  });

  it("is all zeros for an empty sprint", () => {
    expect(sprintStats(7, [], columns).total).toBe(0);
  });
});

describe("ordering", () => {
  const sprint = (id: number, startDate: string | null): Sprint => ({
    id,
    name: null,
    startDate,
    endDate: null,
    status: "COMPLETED",
  });
  const list = [sprint(1, "2026-10-05T00:00:00.000Z"), sprint(3, null), sprint(2, "2026-10-19T00:00:00.000Z")];

  it("sorts newest first", () => {
    expect(sortNewestFirst(list).map((s) => s.id)).toEqual([2, 1, 3]);
  });

  it("sorts oldest first and puts undated sprints last", () => {
    expect(sortOldestFirst(list).map((s) => s.id)).toEqual([1, 2, 3]);
  });
});

describe("hours", () => {
  it("formats minutes as hours", () => {
    expect(formatHours(0)).toBe("0 h");
    expect(formatHours(90)).toBe("1.5 h");
    expect(formatHours(1740)).toBe("29 h");
  });

  it("shows the difference between spent and planned", () => {
    expect(resultLabel(1560, 1860)).toBe("+5 h");
    expect(resultLabel(1200, 600)).toBe("-10 h");
    expect(resultLabel(1200, 0)).toBe("—");
  });
});

describe("chart helpers", () => {
  it("shortens sprint names for the axis", () => {
    expect(chartLabel("Sprint 12")).toBe("S12");
    expect(chartLabel("Alpha")).toBe("Alpha");
    expect(chartLabel("Authentication")).toBe("Authe…");
  });

  it("scales bars and keeps small values visible", () => {
    expect(barHeight(50, 100, 150)).toBe(75);
    expect(barHeight(0, 100, 150)).toBe(0);
    expect(barHeight(1, 1000, 150)).toBe(2);
    expect(barHeight(5, 0, 150)).toBe(0);
  });
});

describe("sprint picker", () => {
  const sp = (id: number, name: string, status: Sprint["status"], startDate: string | null): Sprint => ({
    id,
    name,
    status,
    startDate,
    endDate: null,
  });
  const list = [
    sp(1, "Sprint 1", "COMPLETED", "2026-09-01T00:00:00.000Z"),
    sp(2, "Sprint 2", "COMPLETED", "2026-10-01T00:00:00.000Z"),
    sp(3, "Sprint 3", "ACTIVE", "2026-11-01T00:00:00.000Z"),
    sp(5, "Sprint 5", "PLANNED", "2026-12-15T00:00:00.000Z"),
    sp(4, "Sprint 4", "PLANNED", "2026-12-01T00:00:00.000Z"),
  ];

  it("lists active first, then planned oldest first, then completed newest first", () => {
    expect(pickerOrder(list).map((s) => s.id)).toEqual([3, 4, 5, 2, 1]);
  });

  it("labels running and finished sprints", () => {
    expect(sprintOptionLabel(list[2] as Sprint)).toBe("Sprint 3 · active");
    expect(sprintOptionLabel(list[0] as Sprint)).toBe("Sprint 1 · completed");
    expect(sprintOptionLabel(list[3] as Sprint)).toBe("Sprint 5");
    expect(sprintOptionLabel({ ...(list[3] as Sprint), name: null })).toBe("Sprint 5");
  });
});

describe("sprint length presets", () => {
  it("moves a day by whole days, across months and years", () => {
    expect(addDays("2026-11-17", 7)).toBe("2026-11-24");
    expect(addDays("2026-11-25", 14)).toBe("2026-12-09");
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2028-02-25", 7)).toBe("2028-03-03");
    expect(addDays("2026-11-17", -17)).toBe("2026-10-31");
  });

  it("ends a sprint a whole number of weeks after its start", () => {
    expect(endForWeeks("2026-11-17", 1)).toBe("2026-11-24");
    expect(endForWeeks("2026-11-17", 2)).toBe("2026-12-01");
    expect(endForWeeks("2026-11-17", 4)).toBe("2026-12-15");
  });

  it("recognises the preset that matches a pair of dates", () => {
    expect(sprintWeeks("2026-11-17T00:00:00.000Z", "2026-11-24T00:00:00.000Z")).toBe(1);
    expect(sprintWeeks("2026-11-17T00:00:00.000Z", "2026-12-01T00:00:00.000Z")).toBe(2);
    expect(sprintWeeks("2026-11-17T00:00:00.000Z", "2026-11-26T00:00:00.000Z")).toBeNull();
    expect(sprintWeeks("2026-11-17T00:00:00.000Z", "2027-01-12T00:00:00.000Z")).toBeNull();
    expect(sprintWeeks(null, "2026-11-24T00:00:00.000Z")).toBeNull();
  });

  it("names the lengths", () => {
    expect(weeksLabel(1)).toBe("1 week");
    expect(weeksLabel(3)).toBe("3 weeks");
  });
});

describe("deadlines and folders", () => {
  const sp = (id: number, status: Sprint["status"], endDate: string | null): Sprint => ({
    id,
    name: `Sprint ${id}`,
    status,
    startDate: "2026-10-01T00:00:00.000Z",
    endDate,
  });
  const day = (value: string) => `${value}T00:00:00.000Z`;

  it("finds the active sprint", () => {
    expect(activeSprint([sp(1, "COMPLETED", null), sp(2, "ACTIVE", null)])?.id).toBe(2);
    expect(activeSprint([sp(1, "PLANNED", null)])).toBeUndefined();
  });

  it("picks the closest end date that is still ahead", () => {
    const list = [
      sp(1, "COMPLETED", day("2026-11-18")),
      sp(2, "ACTIVE", day("2026-11-30")),
      sp(3, "PLANNED", day("2026-11-20")),
      sp(4, "PLANNED", null),
    ];
    const deadline = nearestDeadline(list, "2026-11-17");
    expect(deadline?.sprint.id).toBe(3);
    expect(deadline?.date).toBe("2026-11-20");
    expect(deadline?.days).toBe(3);
  });

  it("counts today as a deadline that has not passed", () => {
    expect(nearestDeadline([sp(1, "ACTIVE", day("2026-11-17"))], "2026-11-17")?.days).toBe(0);
  });

  it("falls back to the oldest overdue sprint, with negative days", () => {
    const deadline = nearestDeadline([sp(1, "ACTIVE", day("2026-11-10")), sp(2, "PLANNED", day("2026-11-12"))], "2026-11-17");
    expect(deadline?.sprint.id).toBe(1);
    expect(deadline?.days).toBe(-7);
  });

  it("words a deadline", () => {
    const base = sp(1, "ACTIVE", day("2026-11-20"));
    expect(deadlineLabel({ sprint: base, date: "2026-11-20", days: 3 })).toBe("in 3 days");
    expect(deadlineLabel({ sprint: base, date: "2026-11-18", days: 1 })).toBe("in 1 day");
    expect(deadlineLabel({ sprint: base, date: "2026-11-17", days: 0 })).toBe("today");
    expect(deadlineLabel({ sprint: base, date: "2026-11-15", days: -2 })).toBe("2 days overdue");
    expect(formatDay("2026-11-20")).toBe("Nov 20");
  });

  it("has no deadline without dates or open sprints", () => {
    expect(nearestDeadline([], "2026-11-17")).toBeNull();
    expect(nearestDeadline([sp(1, "ACTIVE", null), sp(2, "COMPLETED", day("2026-12-01"))], "2026-11-17")).toBeNull();
  });

  it("counts only tasks outside every sprint, not those of finished ones", () => {
    const list = [sp(1, "COMPLETED", null), sp(2, "ACTIVE", null), sp(3, "PLANNED", null)];
    const tasks = [task(1, 1, 1, null), task(2, 1, 2, null), task(3, 1, 3, null), task(4, 1, null, null)];
    expect(tasksWithoutSprint(tasks, list)).toBe(1);
    expect(tasksWithoutSprint(tasks.slice(0, 3), list)).toBe(0);
  });

  it("groups tasks into sprint folders and a last folder for tasks without a sprint", () => {
    const list = [sp(1, "COMPLETED", null), sp(2, "ACTIVE", null), sp(3, "PLANNED", null)];
    const tasks = [task(1, 1, 2, null), task(2, 1, null, null), task(3, 1, 1, null), task(4, 1, 99, null), task(5, 1, 2, null)];
    const folders = sprintFolders(tasks, list);
    expect(folders.map((f) => f.key)).toEqual(["sprint-2", "sprint-3", "sprint-1", "no-sprint"]);
    expect(folders.map((f) => f.tasks.map((t) => t.id))).toEqual([[1, 5], [], [3], [2, 4]]);
    expect(folders[3]?.sprint).toBeNull();
  });

  it("returns only the no-sprint folder when there are no sprints", () => {
    const folders = sprintFolders([task(1, 1, null, null)], []);
    expect(folders).toHaveLength(1);
    expect(folders[0]?.tasks).toHaveLength(1);
  });
});

describe("sprintEndNotice", () => {
  const running = {
    id: 1,
    name: "Sprint 1",
    startDate: "2026-11-16T00:00:00.000Z",
    endDate: "2026-11-30T00:00:00.000Z",
    status: "ACTIVE" as const,
  };

  it("stays quiet while more than a day is left", () => {
    expect(sprintEndNotice(running, "2026-11-28", 3)).toBeNull();
  });

  it("warns the day before and on the day", () => {
    expect(sprintEndNotice(running, "2026-11-29", 3)).toEqual({
      tone: "soon",
      message: "Sprint 1 ends tomorrow. 3 tasks are not done.",
    });
    expect(sprintEndNotice(running, "2026-11-30", 1)).toEqual({
      tone: "today",
      message: "Sprint 1 ends today. 1 task is not done.",
    });
  });

  it("says how long the sprint is overdue", () => {
    expect(sprintEndNotice(running, "2026-12-01", 0)?.message).toBe(
      "Sprint 1 ended yesterday and is still running. All its tasks are done.",
    );
    expect(sprintEndNotice(running, "2026-12-04", 2)).toEqual({
      tone: "overdue",
      message: "Sprint 1 ended 4 days ago and is still running. 2 tasks are not done.",
    });
  });

  it("ignores sprints that are not running or have no end date", () => {
    expect(sprintEndNotice({ ...running, status: "COMPLETED" }, "2026-12-10", 1)).toBeNull();
    expect(sprintEndNotice({ ...running, status: "PLANNED" }, "2026-12-10", 1)).toBeNull();
    expect(sprintEndNotice({ ...running, endDate: null }, "2026-12-10", 1)).toBeNull();
  });
});

describe("timeLeftLabel", () => {
  it("counts days left, today and overdue", () => {
    expect(timeLeftLabel("2026-11-30T00:00:00.000Z", "2026-11-27")).toBe("3 days left");
    expect(timeLeftLabel("2026-11-30T00:00:00.000Z", "2026-11-29")).toBe("1 day left");
    expect(timeLeftLabel("2026-11-30T00:00:00.000Z", "2026-11-30")).toBe("ends today");
    expect(timeLeftLabel("2026-11-30T00:00:00.000Z", "2026-12-02")).toBe("2 days overdue");
    expect(timeLeftLabel(null, "2026-12-02")).toBeNull();
  });
});
