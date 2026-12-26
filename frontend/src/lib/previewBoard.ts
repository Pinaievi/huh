export interface PreviewCard {
  id: string;
  title: string;
  who: string | null;
  tone: string;
}

export interface PreviewColumn {
  id: string;
  name: string;
  tone: string;
  cards: PreviewCard[];
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Moves a card to `toColumnId`. `index` is the place among the target column's cards
 * once the moved card has been taken out, so dropping on a card's own slot changes nothing.
 */
export function moveCard(
  columns: PreviewColumn[],
  cardId: string,
  toColumnId: string,
  index: number,
): PreviewColumn[] {
  const card = columns.flatMap((column) => column.cards).find((item) => item.id === cardId);
  if (!card || !columns.some((column) => column.id === toColumnId)) return columns;

  return columns.map((column) => {
    const cards = column.cards.filter((item) => item.id !== cardId);
    if (column.id !== toColumnId) {
      return cards.length === column.cards.length ? column : { ...column, cards };
    }
    const at = clamp(index, 0, cards.length);
    return { ...column, cards: [...cards.slice(0, at), card, ...cards.slice(at)] };
  });
}

export function moveColumn(
  columns: PreviewColumn[],
  columnId: string,
  toIndex: number,
): PreviewColumn[] {
  const from = columns.findIndex((column) => column.id === columnId);
  if (from < 0) return columns;
  const to = clamp(toIndex, 0, columns.length - 1);
  if (to === from) return columns;

  const next = [...columns];
  const [moved] = next.splice(from, 1);
  if (moved) next.splice(to, 0, moved);
  return next;
}

export function countCards(columns: PreviewColumn[], columnId?: string): number {
  return columns
    .filter((column) => columnId === undefined || column.id === columnId)
    .reduce((sum, column) => sum + column.cards.length, 0);
}
