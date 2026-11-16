import { describe, expect, it } from "vitest";
import type { Sprint } from "../api/sprints";
import type { Column, Task } from "../api/tasks";
import { formatHours } from "./estimate";
import {
  barHeight,
  chartLabel,
  daysLeft,
  formatDateRange,
  fromDateInput,
  pickerOrder,
  resultLabel,
  sortNewestFirst,
  sortOldestFirst,
  sprintOptionLabel,
  sprintStats,
  toDateInput,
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
