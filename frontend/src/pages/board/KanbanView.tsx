import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  CollisionDetection,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import type { Column, Task } from "../../api/tasks";
import { AddColumn } from "../../components/AddColumn";
import { ColumnHeader } from "../../components/ColumnHeader";
import { ColumnRulesDialog } from "../../components/ColumnRulesDialog";
import { Icon } from "../../components/Icon";
import { useBoardContext } from "../../hooks/useBoard";
import { deadlineState, formatDeadline } from "../../lib/deadline";
import { taskRef } from "../../lib/taskRef";
import { sortedByPosition } from "../../lib/moveTask";
import { formatDateRange, localToday, sprintEndNotice, sprintName, tasksWithoutSprint, timeLeftLabel } from "../../lib/sprints";
import { columnTone, toneStyle, userTone } from "../../lib/tone";
import { moveAllowed } from "../../lib/transitions";

const MAX_SEGMENTS = 12;

const taskDragId = (task: Task) => `task-${task.id}`;
const taskDropId = (task: Task) => `over-task-${task.id}`;
const columnDropId = (column: Column) => `column-${column.id}`;

const isColumnDrag = (data: unknown) => (data as { type?: string } | undefined)?.type === "column";

type DropData = { type: "task"; task: Task } | { type: "column"; column: Column } | undefined;

/** The column a task would land in: the one under the pointer, or the one of the card under it. */
const dropColumnId = (data: unknown): number | null => {
  const over = data as DropData;
  if (over?.type === "task") return over.task.columnId;
  if (over?.type === "column") return over.column.id;
  return null;
};

const columnLabel = (column: Column | undefined) => column?.name ?? (column ? `Column ${column.id}` : "this column");

const collide: CollisionDetection = (args) => {
  if (isColumnDrag(args.active.data.current)) {
    const onlyColumns = {
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith("column-")),
    };
    const columnHits = pointerWithin(onlyColumns);
    return columnHits.length > 0 ? columnHits : closestCenter(onlyColumns);
  }
  const hits = pointerWithin(args);
  const cards = hits.filter((hit) => String(hit.id).startsWith("over-task-"));
  if (cards.length > 0) return cards;
  return hits.length > 0 ? hits : closestCenter(args);
};

const ARROWS: Record<string, [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

const keyboardCoordinates: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates, context: { droppableRects, droppableContainers, collisionRect } },
) => {
  const direction = ARROWS[event.code];
  if (!direction || !collisionRect) return;
  event.preventDefault();

  const [dirX, dirY] = direction;
  const centerX = collisionRect.left + collisionRect.width / 2;
  const centerY = collisionRect.top + collisionRect.height / 2;
  let best: { x: number; y: number; score: number } | null = null;

  for (const container of droppableContainers.getEnabled()) {
    const rect = droppableRects.get(container.id);
    if (!rect) continue;
    const dx = rect.left + rect.width / 2 - centerX;
    const dy = rect.top + rect.height / 2 - centerY;
    const ahead = dirX !== 0 ? dx * dirX : dy * dirY;
    if (ahead <= 8) continue;
    const score = dirX !== 0 ? Math.abs(dx) + 3 * Math.abs(dy) : Math.abs(dy) + 3 * Math.abs(dx);
    if (!best || score < best.score) {
      best = {
        x: rect.left + rect.width / 2 - collisionRect.width / 2,
        y: rect.top + rect.height / 2 - collisionRect.height / 2,
        score,
      };
    }
  }

  return best ? { x: best.x, y: best.y } : currentCoordinates;
};

function Progress({ done, total }: { done: number; total: number }) {
  const segments = Math.min(total, MAX_SEGMENTS);
  const filled = total === 0 ? 0 : Math.round((done / total) * segments);

  return (
    <div className="progress">
      <div className="progress-bar" aria-hidden="true">
        {Array.from({ length: segments }, (_, index) => (
          <span key={index} className={index < filled ? "filled" : undefined} />
        ))}
      </div>
      <span className="mono">
        {done} of {total} done
      </span>
    </div>
  );
}

function assigneeOf(task: Task): { letter: string; id: number } | null {
  const user = task.assignees[0]?.user;
  const name = user?.username ?? user?.email;
  return user && name ? { letter: name.charAt(0).toUpperCase(), id: user.id } : null;
}

interface CardProps {
  task: Task;
  boardCode: string;
  canMove: boolean;
  /** The dragged task may not come into this card's column, so the card is no drop target. */
  dropBlocked?: boolean;
  canDelete: boolean;
  onDelete(task: Task): void;
  onOpen(taskId: number): void;
}

function TaskCardBody({ task, boardCode, canDelete, onDelete }: Omit<CardProps, "canMove" | "onOpen">) {
  const assignee = assigneeOf(task);
  const state = deadlineState(task.deadline, task.completedAt);
  const comments = task._count?.comments ?? 0;

  return (
    <>
      <div className="card-main">
        <button className="card-title" type="button">
          {task.title ?? `Task ${task.id}`}
        </button>
        <span className="card-meta mono">
          <span className="card-ref">{taskRef(boardCode, task)}</span>
          {comments > 0 && (
            <span className="card-comments" title={`${comments} ${comments === 1 ? "comment" : "comments"}`}>
              <Icon name="message" size={12} />
              {comments}
              <span className="visually-hidden"> {comments === 1 ? "comment" : "comments"}</span>
            </span>
          )}
          {state !== null && (
            <span className="deadline card-deadline" data-state={state}>
              <Icon name="clock" size={12} />
              {formatDeadline(task.deadline)}
              {state === "overdue" && <span className="visually-hidden"> (overdue)</span>}
            </span>
          )}
        </span>
      </div>
      <div className="card-side">
        {assignee && (
          <span className="avatar" style={toneStyle(userTone(assignee.id))}>
            {assignee.letter}
          </span>
        )}
        {canDelete && (
          <button
            className="delete-button"
            type="button"
            aria-label={`Delete task ${task.title ?? task.id}`}
            onClick={(event) => {
              event.stopPropagation();
              onDelete(task);
            }}
          >
            <Icon name="x" />
          </button>
        )}
      </div>
    </>
  );
}

function TaskCard({ task, boardCode, canMove, dropBlocked = false, canDelete, onDelete, onOpen }: CardProps) {
  const drag = useDraggable({
    id: taskDragId(task),
    data: { type: "task", task },
    disabled: !canMove,
  });
  const drop = useDroppable({ id: taskDropId(task), data: { type: "task", task } });

  const setRef = (node: HTMLElement | null) => {
    drag.setNodeRef(node);
    drop.setNodeRef(node);
  };

  const classes = ["card-task"];
  if (canMove) classes.push("draggable");
  if (drag.isDragging) classes.push("dragging");
  if (drop.isOver && !drag.isDragging && !dropBlocked) classes.push("drop-target");

  return (
    <article
      ref={setRef}
      className={classes.join(" ")}
      data-task-id={task.id}
      onClick={() => onOpen(task.id)}
      {...(canMove ? drag.listeners : {})}
      {...(canMove ? drag.attributes : {})}
    >
      <TaskCardBody task={task} boardCode={boardCode} canDelete={canDelete} onDelete={onDelete} />
    </article>
  );
}

interface ColumnProps {
  column: Column;
  boardCode: string;
  cards: Task[];
  canMoveTask(task: Task): boolean;
  canDelete: boolean;
  onDelete(task: Task): void;
  onOpen(taskId: number): void;
  index: number;
  total: number;
  canManage: boolean;
  onRename(name: string): Promise<boolean>;
  onDeleteColumn(): void;
  onMoveColumn(delta: -1 | 1): void;
  /**
   * While a task is dragged: whether it may come into this column under the column rules. Null when
   * nothing is dragged, for the task's own column, and on boards without rules.
   */
  drop: "allowed" | "blocked" | null;
  /** The dragged task is over this column. */
  dragOver: boolean;
  /** Name of the column the dragged task comes from. */
  dragFrom: string;
}

function KanbanColumn({
  column,
  boardCode,
  cards,
  canMoveTask,
  canDelete,
  onDelete,
  onOpen,
  index,
  total,
  canManage,
  onRename,
  onDeleteColumn,
  onMoveColumn,
  drop,
  dragOver,
  dragFrom,
}: ColumnProps) {
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: columnDropId(column),
    data: { type: "column", column },
  });
  const drag = useDraggable({
    id: `col-${column.id}`,
    data: { type: "column", column },
    disabled: !canManage,
  });

  const setRef = (node: HTMLElement | null) => {
    setDropRef(node);
    drag.setNodeRef(node);
  };

  const blocked = drop === "blocked";
  const classes = ["column"];
  if ((isOver || dragOver) && !drag.isDragging && !blocked) classes.push("drop-target");
  if (drag.isDragging) classes.push("dragging");
  if (drop === "allowed") classes.push("drop-allowed");
  if (blocked) classes.push("drop-blocked");
  if (blocked && dragOver) classes.push("drop-refused");

  return (
    <section
      ref={setRef}
      className={classes.join(" ")}
      style={toneStyle(columnTone(column))}
      aria-label={column.name ?? `Column ${column.id}`}
      data-column-id={column.id}
    >
      <ColumnHeader
        column={column}
        count={cards.length}
        index={index}
        total={total}
        canManage={canManage}
        onRename={onRename}
        onDelete={onDeleteColumn}
        onMove={onMoveColumn}
        handle={{
          ref: drag.setActivatorNodeRef,
          listeners: drag.listeners,
          attributes: drag.attributes,
        }}
      />
      {cards.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          boardCode={boardCode}
          canMove={canMoveTask(task)}
          dropBlocked={blocked}
          canDelete={canDelete}
          onDelete={onDelete}
          onOpen={onOpen}
        />
      ))}
      {cards.length === 0 && <p className="muted small">Nothing here yet</p>}
      {blocked && (
        <div className="column-blocked" aria-hidden="true">
          <span>
            <Icon name="x" size={14} />
            Not allowed from {dragFrom}
          </span>
        </div>
      )}
    </section>
  );
}

export function KanbanView() {
  const {
    board,
    columns,
    tasks,
    allTasks,
    activeSprint,
    sprints,
    isOwner,
    canManageTask,
    remove,
    move,
    openTask,
    canManageColumns,
    addColumn,
    renameColumn,
    deleteColumn,
    moveColumn,
    moveColumnToIndex,
    columnRules: rules,
    reloadColumnRules,
  } = useBoardContext();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [active, setActive] = useState<Task | null>(null);
  const [activeColumn, setActiveColumn] = useState<Column | null>(null);
  const [overColumnId, setOverColumnId] = useState<number | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const justDragged = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCoordinates }),
  );

  // The board shows the running sprint only; the note under it points at tasks nobody put in a sprint.
  const inSprint = (task: Task) => activeSprint !== undefined && task.sprintId === activeSprint.id;
  const sprintTasks = tasks.filter(inSprint);
  const sprintAll = allTasks.filter(inSprint);
  const loose = tasksWithoutSprint(allTasks, sprints);
  const doneIds = new Set(columns.filter((c) => c.kind === "DONE").map((c) => c.id));
  const done = sprintAll.filter((task) => doneIds.has(task.columnId)).length;
  const today = localToday();
  const left = activeSprint ? timeLeftLabel(activeSprint.endDate, today) : null;
  const endNotice = activeSprint ? sprintEndNotice(activeSprint, today, sprintAll.length - done) : null;

  const columnName = (id: number) => columnLabel(columns.find((c) => c.id === id));
  const dropState = (column: Column): "allowed" | "blocked" | null => {
    if (!active || rules.length === 0 || column.id === active.columnId) return null;
    return moveAllowed(rules, active.columnId, column.id) ? "allowed" : "blocked";
  };
  const overBlocked =
    active !== null && overColumnId !== null && !moveAllowed(rules, active.columnId, overColumnId);

  const endDrag = () => {
    setActive(null);
    setActiveColumn(null);
    setOverColumnId(null);
  };

  const onDragOver = (event: DragOverEvent) => {
    setOverColumnId(isColumnDrag(event.active.data.current) ? null : dropColumnId(event.over?.data.current));
  };

  const onDragStart = (event: DragStartEvent) => {
    setRefused(null);
    const data = event.active.data.current;
    if (isColumnDrag(data)) {
      setActiveColumn((data as { column: Column }).column);
    } else {
      setActive((data?.task as Task | undefined) ?? null);
    }
  };

  const onDragEnd = (event: DragEndEvent) => {
    endDrag();
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
    if (isColumnDrag(event.active.data.current)) {
      const movedColumn = (event.active.data.current as { column: Column }).column;
      const overData = event.over?.data.current as { type?: string; column?: Column } | undefined;
      if (overData?.type === "column" && overData.column && overData.column.id !== movedColumn.id) {
        const index = columns.findIndex((c) => c.id === overData.column?.id);
        void moveColumnToIndex(movedColumn, index);
      }
      return;
    }
    const dragged = event.active.data.current?.task as Task | undefined;
    const over = event.over?.data.current as DropData;
    if (!dragged || !over) return;

    // A move the column rules forbid is not sent: the server would only refuse it.
    const target = dropColumnId(over);
    if (target !== null && !moveAllowed(rules, dragged.columnId, target)) {
      setRefused(
        `Tasks cannot be moved from ${columnName(dragged.columnId)} to ${columnName(target)} on this board.` +
          (canManageColumns ? " You can change this in Column rules." : " The board owner sets which moves are allowed."),
      );
      return;
    }

    if (over.type === "task") {
      if (over.task.id === dragged.id) return;
      const column = sortedByPosition(allTasks, over.task.columnId).filter(
        (task) => task.id !== dragged.id,
      );
      const index = column.findIndex((task) => task.id === over.task.id);
      const draggedRect = event.active.rect.current.translated;
      const overRect = event.over?.rect;
      const below =
        !!draggedRect &&
        !!overRect &&
        draggedRect.top + draggedRect.height / 2 > overRect.top + overRect.height / 2;
      void move(dragged.id, over.task.columnId, index + (below ? 1 : 0));
    } else {
      const count = allTasks.filter((task) => task.columnId === over.column.id).length;
      void move(dragged.id, over.column.id, count);
    }
  };

  return (
    <>
      <div className="board-title">
        <div>
          <h1>{board.name ?? `Board ${board.id}`}</h1>
          {activeSprint && (
            <p className="board-sprint mono">
              {sprintName(activeSprint)}
              <span>{formatDateRange(activeSprint.startDate, activeSprint.endDate)}</span>
              {left !== null && <span>{left}</span>}
            </p>
          )}
        </div>
        <div className="board-title-side">
          {canManageColumns && (
            <button className="add-column" type="button" onClick={() => setRulesOpen(true)}>
              <Icon name="arrow-right" />
              Column rules
            </button>
          )}
          {canManageColumns && <AddColumn onAdd={addColumn} />}
          <Progress done={done} total={sprintAll.length} />
        </div>
      </div>

      {endNotice && (
        <div className="sprint-notice" role="status" data-tone={endNotice.tone}>
          <Icon name="clock" size={16} />
          <span>{endNotice.message}</span>
          {isOwner && <Link to={`/boards/${board.id}/sprints`}>Go to Sprints</Link>}
        </div>
      )}

      {!activeSprint && (
        <section className="sprint-card sprint-empty" aria-label="No active sprint">
          <h2>No active sprint</h2>
          <p className="muted">
            The board shows the tasks of the running sprint.{" "}
            {isOwner ? "Start a sprint to put its tasks here." : "The owner has not started a sprint yet."}{" "}
            All tasks are in the <Link to={`/boards/${board.id}/list`}>List</Link>
            {isOwner && (
              <>
                , sprints are on the <Link to={`/boards/${board.id}/sprints`}>Sprints</Link> page
              </>
            )}
            .
          </p>
        </section>
      )}

      {refused && (
        <div className="sprint-notice drag-refused" role="status" data-tone="overdue">
          <Icon name="x" size={16} />
          <span>{refused}</span>
          {canManageColumns && (
            <button className="link-button" type="button" onClick={() => setRulesOpen(true)}>
              Column rules
            </button>
          )}
          <button className="icon-button" type="button" aria-label="Dismiss" onClick={() => setRefused(null)}>
            <Icon name="x" />
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collide}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={endDrag}
      >
        <div className="columns">
          {columns.map((column, index) => (
            <KanbanColumn
              key={column.id}
              column={column}
              boardCode={board.code}
              index={index}
              total={columns.length}
              canManage={canManageColumns}
              onRename={(name) => renameColumn(column, name)}
              onDeleteColumn={() => void deleteColumn(column)}
              onMoveColumn={(delta) => void moveColumn(column, delta)}
              drop={dropState(column)}
              dragOver={active !== null && overColumnId === column.id}
              dragFrom={active ? columnName(active.columnId) : ""}
              cards={sortedByPosition(sprintTasks, column.id)}
              canMoveTask={canManageTask}
              canDelete={isOwner}
              onDelete={(task) => void remove(task)}
              onOpen={(taskId) => {
                if (!justDragged.current) openTask(taskId);
              }}
            />
          ))}
        </div>
        <DragOverlay>
          {activeColumn ? (
            <div className="column column-ghost" style={toneStyle(columnTone(activeColumn))}>
              <div className="column-head">
                <span className="column-dot" aria-hidden="true" />
                <h2>{activeColumn.name ?? `Column ${activeColumn.id}`}</h2>
              </div>
            </div>
          ) : active ? (
            <article className={overBlocked ? "card-task overlay-card refused" : "card-task overlay-card"}>
              <TaskCardBody task={active} boardCode={board.code} canDelete={false} onDelete={() => {}} />
            </article>
          ) : null}
        </DragOverlay>
      </DndContext>

      {rulesOpen && (
        <ColumnRulesDialog
          boardId={board.id}
          columns={columns}
          onClose={() => {
            setRulesOpen(false);
            void reloadColumnRules();
          }}
        />
      )}

      {activeSprint && loose > 0 && (
        <p className="muted small">
          {loose} {loose === 1 ? "task is" : "tasks are"} not in any sprint. {loose === 1 ? "It is" : "They are"} in the{" "}
          <Link to={`/boards/${board.id}/list`}>List</Link>.
        </p>
      )}

      {!isOwner && (
        <p className="muted small">
          Only the board owner can delete tasks.
          {!board.allowEditOthers && " You can move and edit only the tasks you created."}
        </p>
      )}
    </>
  );
}
