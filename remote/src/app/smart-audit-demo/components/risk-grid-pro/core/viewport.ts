/** Framework-agnostic viewport math for 2D virtualization. */

export interface ColumnLayout {
  /** Prefix sum: left edge of column `i` (same length as widths). */
  left: number[];
  totalWidth: number;
  widths: number[];
}

export function buildColumnLayout(widths: number[]): ColumnLayout {
  const left: number[] = [];
  let x = 0;
  for (let i = 0; i < widths.length; i++) {
    left.push(x);
    x += widths[i]!;
  }
  return { left, totalWidth: x, widths };
}

export interface VisibleIndexRange {
  start: number;
  end: number;
}

/**
 * Visible row indices [start, end] inclusive, with overscan, uniform row height.
 */
export function visibleRowRange(
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  rowCount: number,
  overscan: number,
): VisibleIndexRange {
  if (rowCount <= 0 || rowHeight <= 0) {
    return { start: 0, end: -1 };
  }
  const first = Math.floor(scrollTop / rowHeight);
  const lastExclusive = Math.ceil((scrollTop + viewportHeight) / rowHeight);
  let start = Math.max(0, first - overscan);
  let end = Math.min(rowCount - 1, lastExclusive - 1 + overscan);
  if (start > end) {
    return { start: 0, end: -1 };
  }
  return { start, end };
}

/**
 * Visible column indices [start, end] inclusive from horizontal scroll.
 * @param contentOffset — horizontal offset before column 0 (e.g. sticky row header width).
 */
export function visibleColumnRange(
  scrollLeft: number,
  viewportWidth: number,
  layout: ColumnLayout,
  overscan: number,
  contentOffset = 0,
): VisibleIndexRange {
  const n = layout.widths.length;
  if (n === 0) {
    return { start: 0, end: -1 };
  }
  const right = scrollLeft + viewportWidth;
  let start = 0;
  while (
    start < n &&
    contentOffset + layout.left[start]! + layout.widths[start]! <= scrollLeft
  ) {
    start += 1;
  }
  start = Math.max(0, start - overscan);
  let end = start;
  for (let i = start; i < n; i++) {
    if (contentOffset + layout.left[i]! >= right) break;
    end = i;
  }
  end = Math.min(n - 1, end + overscan);
  if (start > end) {
    return { start: 0, end: -1 };
  }
  return { start, end };
}

export function scrollRowIntoView(
  rowIndex: number,
  rowHeight: number,
  viewportHeight: number,
): { scrollTop: number } {
  const top = rowIndex * rowHeight;
  return { scrollTop: Math.max(0, top - Math.max(0, (viewportHeight - rowHeight) / 2)) };
}

export function scrollColumnIntoView(
  colIndex: number,
  layout: ColumnLayout,
  viewportWidth: number,
  contentOffset = 0,
): { scrollLeft: number } {
  const left = contentOffset + (layout.left[colIndex] ?? 0);
  const w = layout.widths[colIndex] ?? 0;
  return { scrollLeft: Math.max(0, left - Math.max(0, (viewportWidth - w) / 2)) };
}
