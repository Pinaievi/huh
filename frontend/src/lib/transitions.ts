/** A move the board owner allows: tasks may go from one column straight to another. */
export interface ColumnTransition {
  id: number;
  fromColumnId: number;
  toColumnId: number;
}

export type Move = [from: number, to: number];

/** Every move between two different columns, in board order. */
export function allMoves(columnIds: number[]): Move[] {
  return columnIds.flatMap((from) => columnIds.filter((to) => to !== from).map((to): Move => [from, to]));
}

/** Moves only to the column right before or after: a step-by-step workflow. */
export function neighbourMoves(columnIds: number[]): Move[] {
  return columnIds.flatMap((id, index) =>
    [columnIds[index - 1], columnIds[index + 1]]
      .filter((other): other is number => other !== undefined)
      .map((other): Move => [id, other]),
  );
}

export function findTransition(
  rules: ColumnTransition[],
  from: number,
  to: number,
): ColumnTransition | undefined {
  return rules.find((rule) => rule.fromColumnId === from && rule.toColumnId === to);
}

/**
 * Whether the server lets a task move between the two columns. Without any rule every move is free;
 * with rules only the listed ones are. Staying in the same column is always fine.
 */
export function moveAllowed(rules: ColumnTransition[], from: number, to: number): boolean {
  return from === to || rules.length === 0 || findTransition(rules, from, to) !== undefined;
}

/**
 * Whether this rule may be removed. The last rule may not: with no rules left the server allows every
 * move, the opposite of what removing the last arrow means.
 */
export function canRemoveRule(rules: ColumnTransition[]): boolean {
  return rules.length > 1;
}

/**
 * What to change to get exactly the wanted moves. Rules are created before any is removed, so the
 * board never passes through "no rules", which would briefly allow everything.
 */
export function planMoves(rules: ColumnTransition[], wanted: Move[]): { create: Move[]; remove: ColumnTransition[] } {
  const key = (from: number, to: number) => `${from}>${to}`;
  const wantedKeys = new Set(wanted.map(([from, to]) => key(from, to)));
  return {
    create: wanted.filter(([from, to]) => !findTransition(rules, from, to)),
    remove: rules.filter((rule) => !wantedKeys.has(key(rule.fromColumnId, rule.toColumnId))),
  };
}

/** Rules in board order: by the column they start from, then by the one they go to. */
export function sortedRules(rules: ColumnTransition[], columnIds: number[]): ColumnTransition[] {
  const at = (id: number) => columnIds.indexOf(id);
  return [...rules].sort(
    (a, b) => at(a.fromColumnId) - at(b.fromColumnId) || at(a.toColumnId) - at(b.toColumnId),
  );
}

// ---- Drawing the workflow: columns in a row, moves as arcs between them

export const NODE_WIDTH = 140;
export const NODE_HEIGHT = 44;
const NODE_GAP = 52;
const SIDE_PAD = 16;
const EDGE_INSET = 18;
const ARC_BASE = 18;
const ARC_STEP = 24;
const ARC_ROOM = 14;
const MIN_ROOM = 28;

export interface WorkflowNode {
  id: number;
  x: number;
  y: number;
}

export interface WorkflowArrow {
  rule: ColumnTransition;
  /** Forward moves arc above the columns, backward ones below. */
  above: boolean;
  path: string;
  /** Triangle at the end of the arc, pointing into the target column. */
  head: string;
}

export interface WorkflowLayout {
  width: number;
  height: number;
  nodes: WorkflowNode[];
  arrows: WorkflowArrow[];
}

const arcHeight = (distance: number) => ARC_BASE + ARC_STEP * distance;

/**
 * Places the columns in one row and draws every rule as an arc. Where several arcs meet one side of a
 * column, their ends are spread so that arcs to farther columns stay outside nearer ones, like nested
 * brackets, and do not cross near the columns.
 */
export function workflowLayout(columnIds: number[], rules: ColumnTransition[]): WorkflowLayout {
  const index = new Map(columnIds.map((id, i) => [id, i]));
  const usable = rules.filter((rule) => index.has(rule.fromColumnId) && index.has(rule.toColumnId));
  const arcs = usable.map((rule) => {
    const from = index.get(rule.fromColumnId)!;
    const to = index.get(rule.toColumnId)!;
    return { rule, from, to, above: from < to, height: arcHeight(Math.abs(to - from)) };
  });

  const top = Math.max(MIN_ROOM, ...arcs.filter((arc) => arc.above).map((arc) => arc.height + ARC_ROOM));
  const bottom = Math.max(MIN_ROOM, ...arcs.filter((arc) => !arc.above).map((arc) => arc.height + ARC_ROOM));
  const nodeY = top;
  const nodes = columnIds.map((id, i) => ({ id, x: SIDE_PAD + i * (NODE_WIDTH + NODE_GAP), y: nodeY }));

  // Where each arc touches each column: key "arc index:column index" -> x.
  const ends = new Map<string, number>();
  for (const above of [true, false]) {
    columnIds.forEach((_, node) => {
      const here = arcs
        .map((arc, arcIndex) => ({ arc, arcIndex }))
        .filter(({ arc }) => arc.above === above && (arc.from === node || arc.to === node))
        .map(({ arc, arcIndex }) => ({ arcIndex, other: arc.from === node ? arc.to : arc.from }));
      // Arcs from the left come first; on each side the farther column's arc sits on the outside.
      here.sort((a, b) => Number(a.other > node) - Number(b.other > node) || b.other - a.other);
      const left = SIDE_PAD + node * (NODE_WIDTH + NODE_GAP) + EDGE_INSET;
      const span = NODE_WIDTH - 2 * EDGE_INSET;
      here.forEach(({ arcIndex }, i) => {
        ends.set(`${arcIndex}:${node}`, here.length === 1 ? left + span / 2 : left + (span * i) / (here.length - 1));
      });
    });
  }

  const arrows = arcs.map((arc, arcIndex) => {
    const x1 = ends.get(`${arcIndex}:${arc.from}`)!;
    const x2 = ends.get(`${arcIndex}:${arc.to}`)!;
    const edge = arc.above ? nodeY : nodeY + NODE_HEIGHT;
    const peak = arc.above ? edge - arc.height : edge + arc.height;
    const tip = arc.above ? edge - 1 : edge + 1;
    const back = arc.above ? tip - 9 : tip + 9;
    return {
      rule: arc.rule,
      above: arc.above,
      // The arc ends straight into the column; it stops short so the line does not poke through the head.
      path: `M ${x1} ${edge} C ${x1} ${peak}, ${x2} ${peak}, ${x2} ${back}`,
      head: `M ${x2 - 5} ${back} L ${x2 + 5} ${back} L ${x2} ${tip} Z`,
    };
  });

  const width = Math.max(0, columnIds.length * (NODE_WIDTH + NODE_GAP) - NODE_GAP) + 2 * SIDE_PAD;
  return { width, height: top + NODE_HEIGHT + bottom, nodes, arrows };
}
