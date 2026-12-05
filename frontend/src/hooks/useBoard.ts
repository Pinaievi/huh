import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  addMemberByEmail,
  getBoard,
  listMembers,
  removeMember as removeMemberApi,
  updateBoard,
  updateMemberRole,
} from "../api/boards";
import type { Board, Member } from "../api/boards";
import { ApiError } from "../api/client";
import { createColumn, deleteColumn as deleteColumnApi, moveColumnTo, renameColumn as renameColumnApi } from "../api/columns";
import { createSprint, deleteSprint as deleteSprintApi, listSprints, updateSprint } from "../api/sprints";
import type { Sprint, SprintInput, SprintStatus } from "../api/sprints";
import {
  assignTask,
  createTask,
  deleteTask,
  listColumns,
  listTasks,
  listTransitions,
  moveTaskTo,
  unassignTask,
  updateTask,
} from "../api/tasks";
import type { Column, Task, TaskChanges } from "../api/tasks";
import { useAuth } from "../auth/AuthContext";
import { moveTask } from "../lib/moveTask";
import { activeSprint } from "../lib/sprints";
import type { ColumnTransition } from "../lib/transitions";

export interface BoardContext {
  board: Board;
  columns: Column[];
  tasks: Task[];
  allTasks: Task[];
  isOwner: boolean;
  canManageTask(task: Task): boolean;
  remove(task: Task): Promise<void>;
  move(taskId: number, columnId: number, position: number): Promise<void>;
  assignSprint(task: Task, sprintId: number | null): Promise<void>;
  openTask(taskId: number): void;
  canManageColumns: boolean;
  addColumn(name: string): Promise<boolean>;
  renameColumn(column: Column, name: string): Promise<boolean>;
  deleteColumn(column: Column): Promise<void>;
  moveColumn(column: Column, delta: -1 | 1): Promise<void>;
  moveColumnToIndex(column: Column, index: number): Promise<void>;
  /** Which moves between columns the owner allows; empty when every move is free. */
  columnRules: ColumnTransition[];
  reloadColumnRules(): Promise<void>;
  members: Member[];
  currentUserId: number | null;
  addMember(email: string): Promise<string | null>;
  changeRole(member: Member, role: Member["role"]): Promise<void>;
  removeMember(member: Member): Promise<boolean>;
  setAllowEditOthers(value: boolean): Promise<void>;
  sprints: Sprint[];
  activeSprint: Sprint | undefined;
  saveSprint(sprint: Sprint | null, input: SprintInput): Promise<string | null>;
  /** Resolves to false when the server refused the change. */
  setSprintStatus(sprint: Sprint, status: SprintStatus): Promise<boolean>;
  deleteSprint(sprint: Sprint): Promise<string | null>;
}

export const useBoardContext = () => useOutletContext<BoardContext>();

export const errorText = (error: unknown, fallback: string): string =>
  error instanceof ApiError && error.status < 500 ? error.message : fallback;

export function useBoard(boardId: number) {
  const { user } = useAuth();
  const [board, setBoard] = useState<Board | null>(null);
  const [columns, setColumns] = useState<Column[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [columnRules, setColumnRules] = useState<ColumnTransition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const isOwner = members.some((m) => m.userId === user?.id && m.role === "OWNER");

  const load = useCallback(async () => {
    if (!Number.isInteger(boardId)) {
      setLoadError("Board not found");
      setNotFound(true);
      setLoading(false);
      return;
    }
    try {
      const [boardData, columnData, taskData, memberData, sprintData] = await Promise.all([
        getBoard(boardId),
        listColumns(boardId),
        listTasks(boardId),
        listMembers(boardId),
        listSprints(boardId),
      ]);
      setBoard(boardData);
      setColumns(columnData);
      setTasks(taskData);
      setMembers(memberData);
      setSprints(sprintData);
    } catch (e) {
      setNotFound(e instanceof ApiError && e.status === 404);
      setLoadError(errorText(e, "Could not load the board."));
    } finally {
      setLoading(false);
    }
  }, [boardId, user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // The column rules only drive hints; if they cannot be read the board shows none, and the server
  // still checks every move.
  const reloadColumnRules = useCallback(async () => {
    try {
      setColumnRules(await listTransitions(boardId));
    } catch {
      setColumnRules([]);
    }
  }, [boardId]);

  // Read again whenever columns come or go: deleting a column deletes its rules on the server.
  const columnKey = columns.map((column) => column.id).join(",");
  useEffect(() => {
    if (Number.isInteger(boardId)) void reloadColumnRules();
  }, [boardId, columnKey, reloadColumnRules]);

  const running = activeSprint(sprints);

  // New tasks join the running sprint, which is the only one the board shows.
  const add = useCallback(
    async (columnId: number, title: string) => {
      await createTask(boardId, { columnId, title, ...(running ? { sprintId: running.id } : {}) });
      setTasks(await listTasks(boardId));
    },
    [boardId, running],
  );

  const remove = useCallback(
    async (task: Task) => {
      if (!window.confirm(`Delete "${task.title ?? `Task ${task.id}`}"?`)) return;
      setActionError(null);
      try {
        await deleteTask(boardId, task.id);
        setTasks(await listTasks(boardId));
      } catch (e) {
        setActionError(errorText(e, "Could not delete the task."));
      }
    },
    [boardId],
  );

  const move = useCallback(
    async (taskId: number, columnId: number, position: number) => {
      const previous = tasks;
      setActionError(null);
      setTasks(moveTask(previous, taskId, columnId, position));
      try {
        await moveTaskTo(boardId, taskId, { columnId, position });
        setTasks(await listTasks(boardId));
      } catch (e) {
        setActionError(errorText(e, "Could not move the task."));
        // Refused by a column rule this page did not know about: the owner changed them meanwhile.
        if (e instanceof ApiError && e.status === 409) void reloadColumnRules();
        try {
          setTasks(await listTasks(boardId));
        } catch {
          setTasks(previous);
        }
      }
    },
    [boardId, tasks, reloadColumnRules],
  );

  // Kept in step by the task window, so a card shows the right number without reading every task again.
  const setCommentCount = useCallback((taskId: number, count: number) => {
    setTasks((current) =>
      current.some((task) => task.id === taskId && task._count?.comments !== count)
        ? current.map((task) => (task.id === taskId ? { ...task, _count: { ...task._count, comments: count } } : task))
        : current,
    );
  }, []);

  const saveTask = useCallback(
    async (task: Task, changes: TaskChanges, assigneeId: number | null | undefined) => {
      try {
        if (Object.keys(changes).length > 0) {
          await updateTask(boardId, task.id, changes);
        }
        if (assigneeId !== undefined) {
          const keep =
            assigneeId === null ? undefined : task.assignees.find((a) => a.userId === assigneeId);
          for (const assignment of task.assignees) {
            if (assignment !== keep) await unassignTask(boardId, task.id, assignment.id);
          }
          if (assigneeId !== null && !keep) await assignTask(boardId, task.id, assigneeId);
        }
      } finally {
        try {
          setTasks(await listTasks(boardId));
        } catch {
          setActionError("Could not refresh the board.");
        }
      }
    },
    [boardId],
  );

  const assignSprint = useCallback(
    async (task: Task, sprintId: number | null) => {
      if (task.sprintId === sprintId) return;
      const previous = tasks;
      setActionError(null);
      setTasks(previous.map((item) => (item.id === task.id ? { ...item, sprintId } : item)));
      try {
        await updateTask(boardId, task.id, { sprintId });
      } catch (e) {
        setActionError(errorText(e, "Could not change the sprint."));
      }
      try {
        setTasks(await listTasks(boardId));
      } catch {
        setTasks(previous);
        setActionError("Could not refresh the board.");
      }
    },
    [boardId, tasks],
  );

  const refreshColumns = useCallback(async () => {
    setColumns(await listColumns(boardId));
  }, [boardId]);

  const addColumn = useCallback(
    async (name: string) => {
      setActionError(null);
      try {
        await createColumn(boardId, name);
        await refreshColumns();
        return true;
      } catch (e) {
        setActionError(errorText(e, "Could not add the column."));
        return false;
      }
    },
    [boardId, refreshColumns],
  );

  const renameColumn = useCallback(
    async (column: Column, name: string) => {
      setActionError(null);
      try {
        await renameColumnApi(boardId, column.id, name);
        await refreshColumns();
        return true;
      } catch (e) {
        setActionError(errorText(e, "Could not rename the column."));
        return false;
      }
    },
    [boardId, refreshColumns],
  );

  const deleteColumn = useCallback(
    async (column: Column) => {
      const label = column.name ?? `Column ${column.id}`;
      if (tasks.some((task) => task.columnId === column.id)) {
        setActionError(`Move or delete the tasks in "${label}" before deleting it.`);
        return;
      }
      if (!window.confirm(`Delete the column "${label}"?`)) return;
      setActionError(null);
      try {
        await deleteColumnApi(boardId, column.id);
        await refreshColumns();
      } catch (e) {
        setActionError(errorText(e, "Could not delete the column."));
      }
    },
    [boardId, refreshColumns, tasks],
  );

  const moveColumnToIndex = useCallback(
    async (column: Column, index: number) => {
      const ordered = [...columns].sort((a, b) => a.position - b.position);
      const from = ordered.findIndex((c) => c.id === column.id);
      const target = Math.min(Math.max(index, 0), ordered.length - 1);
      if (from < 0 || from === target) return;

      const next = [...ordered];
      const [moved] = next.splice(from, 1);
      if (moved) next.splice(target, 0, moved);
      setColumns(next.map((c, i) => ({ ...c, position: i })));
      setActionError(null);
      try {
        await moveColumnTo(boardId, column.id, target);
      } catch (e) {
        setActionError(errorText(e, "Could not move the column."));
      } finally {
        try {
          await refreshColumns();
        } catch {
          setActionError("Could not refresh the board.");
        }
      }
    },
    [boardId, columns, refreshColumns],
  );

  const moveColumn = useCallback(
    async (column: Column, delta: -1 | 1) => {
      const ordered = [...columns].sort((a, b) => a.position - b.position);
      const index = ordered.findIndex((c) => c.id === column.id);
      if (index < 0) return;
      await moveColumnToIndex(column, index + delta);
    },
    [columns, moveColumnToIndex],
  );

  const refreshMembers = useCallback(async () => {
    setMembers(await listMembers(boardId));
  }, [boardId]);

  const addMember = useCallback(
    async (email: string): Promise<string | null> => {
      try {
        await addMemberByEmail(boardId, email);
        await refreshMembers();
        return null;
      } catch (e) {
        return errorText(e, "Could not add the member.");
      }
    },
    [boardId, refreshMembers],
  );

  const changeRole = useCallback(
    async (member: Member, role: Member["role"]) => {
      if (member.role === role) return;
      setActionError(null);
      try {
        await updateMemberRole(boardId, member.id, role);
      } catch (e) {
        setActionError(errorText(e, "Could not change the role."));
      } finally {
        try {
          await refreshMembers();
        } catch {
          setActionError("Could not refresh the members.");
        }
      }
    },
    [boardId, refreshMembers],
  );

  const removeMember = useCallback(
    async (member: Member): Promise<boolean> => {
      setActionError(null);
      try {
        await removeMemberApi(boardId, member.id);
        if (member.userId !== user?.id) await refreshMembers();
        return true;
      } catch (e) {
        setActionError(errorText(e, "Could not remove the member."));
        return false;
      }
    },
    [boardId, refreshMembers, user?.id],
  );

  const setAllowEditOthers = useCallback(
    async (value: boolean) => {
      setActionError(null);
      try {
        setBoard(await updateBoard(boardId, { allowEditOthers: value }));
      } catch (e) {
        setActionError(errorText(e, "Could not change the board setting."));
      }
    },
    [boardId],
  );

  const saveSprint = useCallback(
    async (sprint: Sprint | null, input: SprintInput): Promise<string | null> => {
      try {
        if (sprint) await updateSprint(boardId, sprint.id, input);
        else await createSprint(boardId, input);
        setSprints(await listSprints(boardId));
        return null;
      } catch (e) {
        return errorText(e, "Could not save the sprint.");
      }
    },
    [boardId],
  );

  const setSprintStatus = useCallback(
    async (sprint: Sprint, status: SprintStatus) => {
      setActionError(null);
      let changed = true;
      try {
        await updateSprint(boardId, sprint.id, { status });
      } catch (e) {
        changed = false;
        setActionError(errorText(e, "Could not change the sprint status."));
      }
      try {
        setSprints(await listSprints(boardId));
      } catch {
        setActionError("Could not refresh the sprints.");
      }
      return changed;
    },
    [boardId],
  );

  const deleteSprint = useCallback(
    async (sprint: Sprint): Promise<string | null> => {
      try {
        await deleteSprintApi(boardId, sprint.id);
      } catch (e) {
        return errorText(e, "Could not delete the sprint.");
      }
      try {
        const [sprintData, taskData] = await Promise.all([listSprints(boardId), listTasks(boardId)]);
        setSprints(sprintData);
        setTasks(taskData);
      } catch {
        setActionError("Could not refresh the board.");
      }
      return null;
    },
    [boardId],
  );

  // Mirrors the server: the owner, anyone when "allow edit others" is on, or the task's creator.
  const canManageTask = useCallback(
    (task: Task) =>
      isOwner || board?.allowEditOthers === true || (user !== null && task.creatorId === user.id),
    [isOwner, board?.allowEditOthers, user],
  );

  return {
    board,
    columns,
    tasks,
    members,
    sprints,
    activeSprint: running,
    isOwner,
    canManageTask,
    loading,
    loadError,
    notFound,
    actionError,
    add,
    remove,
    move,
    assignSprint,
    saveTask,
    addColumn,
    renameColumn,
    deleteColumn,
    moveColumn,
    moveColumnToIndex,
    addMember,
    changeRole,
    removeMember,
    setAllowEditOthers,
    saveSprint,
    setSprintStatus,
    deleteSprint,
    columnRules,
    reloadColumnRules,
    setCommentCount,
    currentUserId: user?.id ?? null,
  };
}
