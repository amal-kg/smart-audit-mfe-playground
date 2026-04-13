import type { ColumnDef } from './column-def';

/** In-memory row store: stable row ids + mutable cell map per row. */
export class RowStore {
  private rowIds: string[] = [];
  private rows = new Map<string, Record<string, unknown>>();

  constructor(initial?: { ids: string[]; values: Record<string, unknown>[] }) {
    if (initial) {
      this.rowIds = [...initial.ids];
      for (let i = 0; i < this.rowIds.length; i++) {
        this.rows.set(this.rowIds[i]!, { ...initial.values[i] });
      }
    }
  }

  get rowCount(): number {
    return this.rowIds.length;
  }

  getRowId(rowIndex: number): string | undefined {
    return this.rowIds[rowIndex];
  }

  getRowIndex(rowId: string): number {
    return this.rowIds.indexOf(rowId);
  }

  getCell(rowIndex: number, colId: string): unknown {
    const id = this.rowIds[rowIndex];
    if (id == null) return undefined;
    return this.rows.get(id)?.[colId];
  }

  setCell(rowIndex: number, colId: string, value: unknown): void {
    const id = this.rowIds[rowIndex];
    if (id == null) return;
    const cur = this.rows.get(id) ?? {};
    this.rows.set(id, { ...cur, [colId]: value });
  }

  patchRow(rowIndex: number, patch: Record<string, unknown>): void {
    const id = this.rowIds[rowIndex];
    if (id == null) return;
    const cur = this.rows.get(id) ?? {};
    this.rows.set(id, { ...cur, ...patch });
  }

  getRowRecord(rowIndex: number): Record<string, unknown> | undefined {
    const id = this.rowIds[rowIndex];
    if (id == null) return undefined;
    return { ...this.rows.get(id) };
  }

  insertRow(at: number, rowId: string, record: Record<string, unknown>): void {
    this.rowIds.splice(at, 0, rowId);
    this.rows.set(rowId, { ...record });
  }

  duplicateRow(at: number, columns: ColumnDef[]): void {
    const srcId = this.rowIds[at];
    if (srcId == null) return;
    const copy: Record<string, unknown> = { ...this.rows.get(srcId) };
    const newId = `${srcId}__copy_${Date.now()}`;
    const idCol = columns[0]?.id;
    if (idCol && copy[idCol] !== undefined) {
      copy[idCol] = String(copy[idCol]) + ' (copy)';
    }
    this.insertRow(at + 1, newId, copy);
  }

  deleteRow(at: number): void {
    const id = this.rowIds[at];
    if (id == null) return;
    this.rowIds.splice(at, 1);
    this.rows.delete(id);
  }

  /** Replace all data (e.g. after sort permutation). */
  replaceOrder(newIds: string[]): void {
    this.rowIds = [...newIds];
  }

  swapRows(a: number, b: number): void {
    if (a === b) return;
    const t = this.rowIds[a];
    this.rowIds[a] = this.rowIds[b]!;
    this.rowIds[b] = t!;
  }

  snapshot(): { ids: string[]; values: Map<string, Record<string, unknown>> } {
    return {
      ids: [...this.rowIds],
      values: new Map(this.rows),
    };
  }

  restore(snap: { ids: string[]; values: Map<string, Record<string, unknown>> }): void {
    this.rowIds = [...snap.ids];
    this.rows = new Map(snap.values);
  }
}
