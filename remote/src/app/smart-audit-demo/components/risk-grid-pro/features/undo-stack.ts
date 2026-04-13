import type { RowStore } from '../model/row-store';

export type UndoCommand =
  | {
      kind: 'patch';
      patches: { rowIndex: number; colId: string; oldValue: unknown; newValue: unknown }[];
    }
  | { kind: 'snapshot'; before: { ids: string[]; values: Map<string, Record<string, unknown>> } };

const MAX_UNDO = 100;

export class UndoStack {
  private past: UndoCommand[] = [];
  private future: UndoCommand[] = [];

  push(cmd: UndoCommand): void {
    this.past.push(cmd);
    if (this.past.length > MAX_UNDO) this.past.shift();
    this.future.length = 0;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(store: RowStore, columns: { id: string }[]): boolean {
    const cmd = this.past.pop();
    if (!cmd) return false;
    if (cmd.kind === 'patch') {
      for (const p of cmd.patches) {
        store.setCell(p.rowIndex, p.colId, p.oldValue);
      }
      this.future.push(cmd);
      return true;
    }
    void columns;
    return false;
  }

  redo(store: RowStore, columns: { id: string }[]): boolean {
    const cmd = this.future.pop();
    if (!cmd) return false;
    if (cmd.kind === 'patch') {
      for (const p of cmd.patches) {
        store.setCell(p.rowIndex, p.colId, p.newValue);
      }
      this.past.push(cmd);
      return true;
    }
    void columns;
    return false;
  }

  clear(): void {
    this.past.length = 0;
    this.future.length = 0;
  }
}
