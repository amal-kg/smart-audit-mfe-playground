/** Normalized inclusive rectangle. */
export interface CellRange {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

export function normalizeRange(
  anchorR: number,
  anchorC: number,
  focusR: number,
  focusC: number,
): CellRange {
  return {
    r0: Math.min(anchorR, focusR),
    r1: Math.max(anchorR, focusR),
    c0: Math.min(anchorC, focusC),
    c1: Math.max(anchorC, focusC),
  };
}

export function rangeContains(r: CellRange, row: number, col: number): boolean {
  return row >= r.r0 && row <= r.r1 && col >= r.c0 && col <= r.c1;
}

export function rangeCellCount(r: CellRange): number {
  return (r.r1 - r.r0 + 1) * (r.c1 - r.c0 + 1);
}
