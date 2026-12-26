import { useEffect, useState } from "react";
import { listMembers } from "../api/boards";
import { countCommits } from "../api/github";
import { listSprints } from "../api/sprints";
import { listTasks } from "../api/tasks";
import type { Deadline } from "../lib/sprints";
import { activeSprint, localToday, nearestDeadline, sprintName } from "../lib/sprints";

export interface BoardStats {
  /** Each figure is `null` when that request failed, so one bad call does not blank the card. */
  tasks: number | null;
  members: number | null;
  commits: { count: number; capped: boolean } | null;
  activeSprint: string | null | undefined;
  deadline: Deadline | null | undefined;
}

/** Loads the numbers shown under a board on the boards page. `undefined` fields are still loading. */
export function useBoardStats(boardId: number): { stats: BoardStats | null } {
  const [stats, setStats] = useState<BoardStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [tasks, members, sprints, commits] = await Promise.allSettled([
        listTasks(boardId),
        listMembers(boardId),
        listSprints(boardId),
        countCommits(boardId),
      ]);
      if (cancelled) return;
      const sprintList = sprints.status === "fulfilled" ? sprints.value : null;
      const active = sprintList ? activeSprint(sprintList) : undefined;
      setStats({
        tasks: tasks.status === "fulfilled" ? tasks.value.length : null,
        members: members.status === "fulfilled" ? members.value.length : null,
        commits: commits.status === "fulfilled" ? commits.value : null,
        activeSprint: sprintList ? (active ? sprintName(active) : null) : undefined,
        deadline: sprintList ? nearestDeadline(sprintList, localToday()) : undefined,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [boardId]);

  return { stats };
}
