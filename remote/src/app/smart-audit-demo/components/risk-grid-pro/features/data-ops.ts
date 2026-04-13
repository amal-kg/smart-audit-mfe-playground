import type { ColumnDef } from '../model/column-def';
import type { RowStore } from '../model/row-store';

export interface SortModelEntry {
  colId: string;
  dir: 'asc' | 'desc';
}

export interface FilterModel {
  /** colId -> substring match (client demo) */
  text: Record<string, string>;
}

export interface GroupModel {
  groupByColId: string | null;
}

export function sortRowIds(
  store: RowStore,
  columns: ColumnDef[],
  sort: SortModelEntry[],
): void {
  if (sort.length === 0) return;
  const col = columns.find((c) => c.id === sort[0]!.colId);
  if (!col) return;
  const dir = sort[0]!.dir;
  const pairs: { id: string; v: unknown }[] = [];
  const n = store.rowCount;
  for (let r = 0; r < n; r++) {
    const id = store.getRowId(r);
    if (id) pairs.push({ id, v: store.getCell(r, col.id) });
  }
  pairs.sort((a, b) => {
    const cmp = compareValues(a.v, b.v);
    return dir === 'asc' ? cmp : -cmp;
  });
  store.replaceOrder(pairs.map((p) => p.id));
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

/** Returns row indices that match all text filters (AND). */
export function filterRowIndices(
  store: RowStore,
  columns: ColumnDef[],
  filter: FilterModel,
): number[] {
  const keys = Object.keys(filter.text).filter((k) => filter.text[k]!.trim());
  if (keys.length === 0) {
    return Array.from({ length: store.rowCount }, (_, i) => i);
  }
  const out: number[] = [];
  void columns;
  for (let r = 0; r < store.rowCount; r++) {
    let ok = true;
    for (const colId of keys) {
      const q = filter.text[colId]!.trim().toLowerCase();
      const v = store.getCell(r, colId);
      const s = String(v ?? '').toLowerCase();
      if (!s.includes(q)) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(r);
  }
  return out;
}

export interface AggregateResult {
  sum: number;
  count: number;
  avg: number;
}

export function aggregateColumn(
  store: RowStore,
  rowIndices: number[],
  colId: string,
): AggregateResult {
  let sum = 0;
  let count = 0;
  for (const r of rowIndices) {
    const v = store.getCell(r, colId);
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isNaN(n)) {
      sum += n;
      count += 1;
    }
  }
  return { sum, count, avg: count ? sum / count : 0 };
}
