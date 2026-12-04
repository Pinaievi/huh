/** A move the board owner allows: tasks may go from one column straight to another. */
export interface ColumnTransition {
  id: number;
  fromColumnId: number;
  toColumnId: number;
}

/** Every move between two different columns, in board order. */
export function allMoves(columnIds: number[]): Array<[number, number]> {
  return columnIds.flatMap((from) => columnIds.filter((to) => to !== from).map((to) => [from, to] as [number, number]));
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
 * move, the opposite of what unticking the last box means.
 */
export function canRemoveRule(rules: ColumnTransition[]): boolean {
  return rules.length > 1;
}
