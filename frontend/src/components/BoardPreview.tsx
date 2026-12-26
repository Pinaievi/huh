import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type { CollisionDetection, DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { countCards, moveCard, moveColumn } from "../lib/previewBoard";
import type { PreviewCard, PreviewColumn } from "../lib/previewBoard";
import { toneStyle } from "../lib/tone";
import { Icon } from "./Icon";

const INITIAL: PreviewColumn[] = [
  {
    id: "backlog",
    name: "Backlog",
    tone: "#8aa4ff",
    cards: [
      { id: "rate-limit", title: "Rate limiting for the public API", who: "C", tone: "#5ee6a8" },
      { id: "emails", title: "Write onboarding emails", who: "A", tone: "#8aa4ff" },
      { id: "contrast", title: "Audit colour contrast", who: null, tone: "" },
    ],
  },
  {
    id: "progress",
    name: "In progress",
    tone: "#08f0ff",
    cards: [
      { id: "telegram", title: "Telegram notifications for sprint results", who: "B", tone: "#ffc857" },
      { id: "settings", title: "Board settings screen", who: "A", tone: "#8aa4ff" },
    ],
  },
  {
    id: "done",
    name: "Done",
    tone: "#5ee6a8",
    cards: [
      { id: "auth", title: "Login and registration pages", who: "A", tone: "#8aa4ff" },
      { id: "structure", title: "Project structure and dev stack", who: "C", tone: "#5ee6a8" },
    ],
  },
];

const SEGMENTS = 20;

type DragData = { type: "card"; card: PreviewCard } | { type: "column"; column: PreviewColumn };

const columnDropId = (column: PreviewColumn) => `preview-column-${column.id}`;
const cardDropId = (card: PreviewCard) => `preview-over-${card.id}`;

const collide: CollisionDetection = (args) => {
  if ((args.active.data.current as DragData | undefined)?.type === "column") {
    const onlyColumns = {
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith("preview-column-")),
    };
    const hits = pointerWithin(onlyColumns);
    return hits.length > 0 ? hits : closestCenter(onlyColumns);
  }
  const hits = pointerWithin(args);
  const cards = hits.filter((hit) => String(hit.id).startsWith("preview-over-"));
  if (cards.length > 0) return cards;
  return hits.length > 0 ? hits : closestCenter(args);
};

function CardBody({ card }: { card: PreviewCard }) {
  return (
    <>
      <span>{card.title}</span>
      {card.who && (
        <span className="avatar" style={toneStyle(card.tone)} aria-hidden="true">
          {card.who}
        </span>
      )}
    </>
  );
}

function DemoCard({ card }: { card: PreviewCard }) {
  const drag = useDraggable({ id: `preview-card-${card.id}`, data: { type: "card", card } satisfies DragData });
  const drop = useDroppable({ id: cardDropId(card), data: { type: "card", card } satisfies DragData });

  const classes = ["preview-card"];
  if (drag.isDragging) classes.push("dragging");
  if (drop.isOver && !drag.isDragging) classes.push("drop-target");

  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      className={classes.join(" ")}
      {...drag.listeners}
      {...drag.attributes}
    >
      <CardBody card={card} />
    </div>
  );
}

function DemoColumn({ column }: { column: PreviewColumn }) {
  const drop = useDroppable({
    id: columnDropId(column),
    data: { type: "column", column } satisfies DragData,
  });
  const drag = useDraggable({
    id: `preview-drag-column-${column.id}`,
    data: { type: "column", column } satisfies DragData,
  });

  const classes = ["preview-column"];
  if (drop.isOver && !drag.isDragging) classes.push("drop-target");
  if (drag.isDragging) classes.push("dragging");

  return (
    <div
      ref={(node) => {
        drop.setNodeRef(node);
        drag.setNodeRef(node);
      }}
      className={classes.join(" ")}
      style={toneStyle(column.tone)}
      role="group"
      aria-label={column.name}
    >
      <div className="preview-column-head">
        <span className="preview-column-name">
          <button
            className="drag-handle"
            type="button"
            ref={drag.setActivatorNodeRef}
            aria-label={`Drag column ${column.name}`}
            {...drag.listeners}
            {...drag.attributes}
          >
            <Icon name="grip" />
          </button>
          <span className="column-dot" aria-hidden="true" />
          {column.name}
        </span>
        <span className="mono">{column.cards.length}</span>
      </div>
      {column.cards.map((card) => (
        <DemoCard key={card.id} card={card} />
      ))}
    </div>
  );
}

export function BoardPreview() {
  // A throwaway demo: the arrangement lives in state only and resets on reload.
  const [columns, setColumns] = useState(INITIAL);
  const [activeCard, setActiveCard] = useState<PreviewCard | null>(null);
  const [activeColumn, setActiveColumn] = useState<PreviewColumn | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const total = countCards(columns);
  const done = countCards(columns, "done");
  const filled = total === 0 ? 0 : Math.round((done / total) * SEGMENTS);

  const onDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as DragData | undefined;
    if (data?.type === "column") setActiveColumn(data.column);
    else if (data?.type === "card") setActiveCard(data.card);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setActiveCard(null);
    setActiveColumn(null);
    const dragged = event.active.data.current as DragData | undefined;
    const over = event.over?.data.current as DragData | undefined;
    if (!dragged || !over) return;

    if (dragged.type === "column") {
      if (over.type !== "column" || over.column.id === dragged.column.id) return;
      setColumns((current) =>
        moveColumn(
          current,
          dragged.column.id,
          current.findIndex((column) => column.id === over.column.id),
        ),
      );
      return;
    }

    if (over.type === "column") {
      setColumns((current) => moveCard(current, dragged.card.id, over.column.id, Number.POSITIVE_INFINITY));
      return;
    }

    if (over.card.id === dragged.card.id) return;
    const draggedRect = event.active.rect.current.translated;
    const overRect = event.over?.rect;
    const below =
      !!draggedRect &&
      !!overRect &&
      draggedRect.top + draggedRect.height / 2 > overRect.top + overRect.height / 2;
    setColumns((current) => {
      const target = current.find((column) => column.cards.some((card) => card.id === over.card.id));
      if (!target) return current;
      const rest = target.cards.filter((card) => card.id !== dragged.card.id);
      const index = rest.findIndex((card) => card.id === over.card.id) + (below ? 1 : 0);
      return moveCard(current, dragged.card.id, target.id, index);
    });
  };

  const onDragCancel = () => {
    setActiveCard(null);
    setActiveColumn(null);
  };

  return (
    <aside className="auth-aside" aria-label="Board demo. Drag columns and cards to try it out.">
      <p className="auth-pitch">
        Plan sprints and move work across <span className="pitch-accent">one board</span>
      </p>

      <div className="preview">
        <div className="preview-bar">
          <span className="preview-name">Team project</span>
          <span className="preview-meta mono">
            Sprint 3 · {done} of {total} done
          </span>
          <span className="progress-bar" aria-hidden="true">
            {Array.from({ length: SEGMENTS }, (_, index) => (
              <span key={index} className={index < filled ? "filled" : undefined} />
            ))}
          </span>
        </div>

        <DndContext
          sensors={sensors}
          collisionDetection={collide}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <div className="preview-columns">
            {columns.map((column) => (
              <DemoColumn key={column.id} column={column} />
            ))}
          </div>
          <DragOverlay>
            {activeColumn ? (
              <div className="preview-column preview-column-ghost" style={toneStyle(activeColumn.tone)}>
                <div className="preview-column-head">
                  <span className="preview-column-name">
                    <span className="column-dot" aria-hidden="true" />
                    {activeColumn.name}
                  </span>
                  <span className="mono">{activeColumn.cards.length}</span>
                </div>
              </div>
            ) : activeCard ? (
              <div className="preview-card overlay-card">
                <CardBody card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </aside>
  );
}
