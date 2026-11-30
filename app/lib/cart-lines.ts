type MaybeChildLine = {
  quantity?: number | null;
  parentRelationship?: {parent?: {id: string} | null} | null;
};

/**
 * True for a line attached to another (e.g. the personalization charge of a
 * piece). Such lines follow their parent: the bag shows no controls for them.
 */
export function isChildCartLine(line: object): boolean {
  return (
    'parentRelationship' in line &&
    Boolean((line as MaybeChildLine).parentRelationship?.parent)
  );
}

/**
 * Splits a line's children into attached lines (charges, shown compactly with
 * the piece) and the rest (e.g. bundle components, shown as nested lines).
 */
export function splitChildLines<T extends object>(
  children: readonly T[] | undefined,
): {attached: T[]; nested: T[]} {
  const attached: T[] = [];
  const nested: T[] = [];
  for (const child of children ?? []) {
    (isChildCartLine(child) ? attached : nested).push(child);
  }
  return {attached, nested};
}

/**
 * The number of pieces in the bag: attached lines (charges, add-ons) are not
 * counted, so one personalized bracelet reads as one item.
 */
export function cartItemCount(
  cart:
    | {
        totalQuantity?: number | null;
        lines?: {nodes?: ReadonlyArray<object> | null} | null;
      }
    | null
    | undefined,
): number {
  const lines = cart?.lines?.nodes;
  if (!lines?.length) return cart?.totalQuantity ?? 0;
  return lines.reduce<number>(
    (count, line) =>
      isChildCartLine(line)
        ? count
        : count + ((line as MaybeChildLine).quantity ?? 0),
    0,
  );
}
