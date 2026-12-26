import { describe, expect, it } from "vitest";
import type { Sprint } from "../api/sprints";
import type { Column, Task } from "../api/tasks";
import { buildSprintReport, reportCsv, reportFileName, reportRows, reportXlsx } from "./sprintReport";

const sprint: Sprint = {
  id: 3,
  name: "Sprint 3",
  startDate: "2026-11-02T00:00:00.000Z",
  endDate: "2026-11-16T00:00:00.000Z",
  status: "COMPLETED",
};

const columns = [
  { id: 1, name: "Backlog", kind: "BACKLOG", position: 0 },
  { id: 2, name: "Done", kind: "DONE", position: 1 },
] as Column[];

const task = (id: number, over: Partial<Task> = {}): Task => ({
  id,
  columnId: 1,
  creatorId: 1,
  sprintId: 3,
  title: `T${id}`,
  description: null,
  estimateMinutes: 60,
  spentMinutes: 0,
  createdAt: new Date(2026, 10, 2, 9, 5).toISOString(),
  completedAt: null,
  deadline: null,
  issueNumber: 1,
  position: id,
  assignees: [],
  ...over,
});

describe("buildSprintReport", () => {
  const tasks = [
    task(1, { columnId: 2, estimateMinutes: 120 }),
    task(2, { estimateMinutes: null }),
    task(3, { estimateMinutes: 30 }),
    task(4, { sprintId: 9 }),
    task(5, { sprintId: null }),
  ];

  it("splits the sprint's own tasks into done and not done", () => {
    const report = buildSprintReport("Main", sprint, tasks, columns);
    expect(report.total).toBe(3);
    expect(report.done.map((t) => t.id)).toEqual([1]);
    expect(report.notDone.map((t) => t.id)).toEqual([2, 3]);
    expect(report.notDone[0]?.status).toBe("Backlog");
  });

  it("adds up estimates and counts the tasks that have none", () => {
    const report = buildSprintReport("Main", sprint, tasks, columns);
    expect(report.plannedMinutes).toBe(150);
    expect(report.doneMinutes).toBe(120);
    expect(report.unestimated).toBe(1);
  });

  it("names assignees and untitled tasks", () => {
    const withPeople = task(7, {
      title: null,
      assignees: [
        { id: 1, userId: 2, user: { id: 2, username: "maria", email: "m@x.io" } },
        { id: 2, userId: 3, user: { id: 3, username: null, email: "o@x.io" } },
      ],
    });
    const report = buildSprintReport("Main", sprint, [withPeople], columns);
    expect(report.notDone[0]).toMatchObject({ title: "Task 7", assignees: "maria, o@x.io" });
  });

  it("copes with an empty sprint", () => {
    const report = buildSprintReport("Main", sprint, [], columns);
    expect(report).toMatchObject({ total: 0, done: [], notDone: [], plannedMinutes: 0, unestimated: 0 });
  });
});

describe("reportCsv", () => {
  it("writes the summary and one line per task", () => {
    const report = buildSprintReport("Main", sprint, [task(1, { columnId: 2, estimateMinutes: 90 }), task(2)], columns);
    const lines = reportCsv(report).split("\r\n");
    expect(lines).toContain("Sprint,Sprint 3");
    expect(lines).toContain("Tasks done,1");
    expect(lines).toContain("Planned hours,2.5");
    expect(lines).toContain("Done,1,T1,,Done,,,1.5,,2026-11-02 09:05,,");
    expect(lines).toContain("Not done,2,T2,,Backlog,,,1,,2026-11-02 09:05,,");
  });

  it("writes who was assigned, the description and the times of a task", () => {
    const full = task(1, {
      columnId: 2,
      description: "Users cannot sign in",
      estimateMinutes: 120,
      spentMinutes: 90,
      completedAt: new Date(2026, 10, 4, 21, 5).toISOString(),
      assignees: [{ id: 1, userId: 2, user: { id: 2, username: "maria", email: "m@x.io" } }],
    });
    const lines = reportCsv(buildSprintReport("Main", sprint, [full], columns)).split("\r\n");
    expect(lines).toContain(
      "Done,1,T1,Users cannot sign in,Done,maria,m@x.io,2,1.5,2026-11-02 09:05,2026-11-04 21:05,2.5",
    );
  });

  it("keeps a description with line breaks and commas in one cell", () => {
    const csv = reportCsv(
      buildSprintReport("Main", sprint, [task(1, { description: "first line\nsecond, line" })], columns),
    );
    expect(csv).toContain('"first line\nsecond, line"');
  });

  it("quotes commas and quotes and defuses formulas", () => {
    const report = buildSprintReport(
      "Main",
      sprint,
      [task(1, { title: 'Fix "login", now' }), task(2, { title: "=HYPERLINK(1)" }), task(3, { title: "-5 bugs" })],
      columns,
    );
    const csv = reportCsv(report);
    expect(csv).toContain('"Fix ""login"", now"');
    expect(csv).toContain(",'=HYPERLINK(1),");
    expect(csv).toContain(",'-5 bugs,");
    const described = reportCsv(buildSprintReport("Main", sprint, [task(1, { description: "@SUM(A1)" })], columns));
    expect(described).toContain(",'@SUM(A1),");
  });
});

describe("reportXlsx", () => {
  it("keeps hours and ids as numbers, so Excel can add them up", () => {
    const report = buildSprintReport("Main", sprint, [task(1, { columnId: 2, estimateMinutes: 90 })], columns);
    const rows = reportRows(report);
    expect(rows).toContainEqual(["Planned hours", 1.5]);
    expect(rows.at(-1)?.slice(0, 3)).toEqual(["Done", 1, "T1"]);
    const sheet = new TextDecoder().decode(reportXlsx(report));
    expect(sheet).toContain("<v>1.5</v>");
    expect(sheet).toContain(">Days from creation to completion</t>");
  });
});

describe("reportFileName", () => {
  it("drops characters a file system refuses", () => {
    const report = buildSprintReport('A/B: "x"?', sprint, [], columns);
    expect(reportFileName(report)).toBe("A B x - Sprint 3 report.csv");
  });

  it("uses the extension of the chosen format", () => {
    const report = buildSprintReport("Main", sprint, [], columns);
    expect(reportFileName(report, "xlsx").endsWith(" report.xlsx")).toBe(true);
  });
});
