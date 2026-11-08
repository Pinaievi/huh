export type PatchPosition = (id: number, position: number) => Promise<unknown>;

export async function reposition(
  ordered: { id: number }[],
  id: number,
  target: number,
  patch: PatchPosition,
): Promise<void> {
  const index = ordered.findIndex((item) => item.id === id);
  const first = ordered[0];

  if (target !== 0 || index <= 0 || !first) {
    await patch(id, target);
    return;
  }

  if (index > 1) await patch(id, 1);
  await patch(first.id, 1);
}
