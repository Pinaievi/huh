import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getBoard, listMembers } from "../api/boards";
import type { Board, Member } from "../api/boards";
import { ApiError } from "../api/client";
import { createColumn, deleteColumn as deleteColumnApi, moveColumnTo, renameColumn as renameColumnApi } from "../api/columns";
import { listSprints } from "../api/sprints";
import type { Sprint } from "../api/sprints";
import {
  assignTask,
  createTask,
  deleteTask,
  listColumns,
  listTasks,
  moveTaskTo,
  unassignTask,
  updateTask,
} from "../api/tasks";
import type { Column, Task, TaskChanges } from "../api/tasks";
import { useAuth } from "../auth/AuthContext";
import { moveTask, sortedByPosition } from "../lib/moveTask";
import { reposition } from "../lib/reposition";

export interface BoardContext {
  board: Board;
  columns: Column[];
  tasks: Task[];
  allTasks: Task[];
  isOwner: boolean;
  canMove: boolean;
  remove(task: Task): Promise<void>;
  move(taskId: number, columnId: number, position: number): Promise<void>;
  openTask(taskId: number): void;
  canManageColumns: boolean;
  addColumn(name: string): Promise<boolean>;
  renameColumn(column: Column, name: string): Promise<boolean>;
  deleteColumn(column: Column): Promise<void>;
  moveColumn(column: Column, delta: -1 | 1): Promise<void>;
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
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!Number.isInteger(boardId)) {
      setLoadError("Board not found");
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
      setIsOwner(memberData.some((m) => m.userId === user?.id && m.role === "OWNER"));
    } catch (e) {
      setLoadError(errorText(e, "Could not load the board."));
    } finally {
      setLoading(false);
    }
  }, [boardId, user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = useCallback(
    async (columnId: number, title: string) => {
      await createTask(boardId, { columnId, title });
      setTasks(await listTasks(boardId));
    },
    [boardId],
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
        const current = previous.find((task) => task.id === taskId);
        if (current && current.columnId === columnId) {
          await reposition(sortedByPosition(previous, columnId), taskId, position, (id, to) =>
            moveTaskTo(boardId, id, { columnId, position: to }),
          );
        } else {
          await moveTaskTo(boardId, taskId, { columnId, position });
        }
        setTasks(await listTasks(boardId));
      } catch (e) {
        setTasks(previous);
        setActionError(errorText(e, "Could not move the task."));
      }
    },
    [boardId, tasks],
  );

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

  const moveColumn = useCallback(
    async (column: Column, delta: -1 | 1) => {
      const ordered = [...columns].sort((a, b) => a.position - b.position);
      const index = ordered.findIndex((c) => c.id === column.id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= ordered.length) return;
      setActionError(null);
      try {
        await reposition(ordered, column.id, target, (id, to) => moveColumnTo(boardId, id, to));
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

  const canMove = isOwner || board?.allowEditOthers === true;

  return {
    board,
    columns,
    tasks,
    members,
    sprints,
    isOwner,
    canMove,
    loading,
    loadError,
    actionError,
    add,
    remove,
    move,
    saveTask,
    addColumn,
    renameColumn,
    deleteColumn,
    moveColumn,
  };
}
