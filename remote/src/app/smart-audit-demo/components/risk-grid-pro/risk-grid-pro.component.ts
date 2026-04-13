import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  AfterViewInit,
  OnDestroy,
  computed,
  effect,
  signal,
  HostListener,
  viewChild,
} from '@angular/core';
import { NgStyle } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  buildColumnLayout,
  visibleRowRange,
  visibleColumnRange,
  scrollRowIntoView,
  scrollColumnIntoView,
} from './core/viewport';
import type { ColumnDef } from './model/column-def';
import { RowStore } from './model/row-store';
import { buildMockColumns, buildMockStore } from './model/mock-data';
import { formatCellValue } from './model/formatters';
import { filterRowIndices, sortRowIds, type FilterModel, type SortModelEntry } from './features/data-ops';
import { normalizeRange, rangeContains, type CellRange } from './features/selection-model';
import { selectionToTsv, parseTsv } from './features/clipboard.util';
import { UndoStack } from './features/undo-stack';
import { GridCellPresenterComponent } from './render/grid-cell-presenter.component';

@Component({
  selector: 'app-risk-grid-pro',
  standalone: true,
  imports: [NgStyle, FormsModule, GridCellPresenterComponent],
  templateUrl: './risk-grid-pro.component.html',
  styleUrl: './risk-grid-pro.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskGridProComponent implements AfterViewInit, OnDestroy {
  private resizeObs: ResizeObserver | null = null;
  /** Coalesce scroll to one signal update per frame (avoids 100% CPU from scroll storms). */
  private scrollRafId: ReturnType<typeof requestAnimationFrame> | null = null;

  private readonly resizeHeaderReservePx = 40;

  /** Match Classic row rhythm (dynamic-risk-row). */
  readonly rowHeight = 40;
  readonly overscan = 4;
  /** Lead columns: select + drag + expand (Classic layout). */
  readonly rowHeaderWidth = 40 + 32 + 40;

  private readonly store = buildMockStore(3000, buildMockColumns());
  private readonly undoStack = new UndoStack();

  /** Bumps on any store mutation so computeds re-read. */
  readonly dataVersion = signal(0);

  readonly columns = signal<ColumnDef[]>(buildMockColumns());

  readonly scrollLeft = signal(0);
  readonly scrollTop = signal(0);
  readonly viewportBodyW = signal(920);
  readonly viewportBodyH = signal(520);

  readonly filterModel = signal<FilterModel>({ text: {} });
  readonly sortModel = signal<SortModelEntry[]>([]);
  readonly groupByColId = signal<string | null>(null);

  readonly clientMode = signal(true);
  readonly saveState = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  readonly conflictHint = signal<string | null>(null);

  /** Virtual row -> physical row in RowStore */
  readonly displayIndices = computed(() => {
    void this.dataVersion();
    return filterRowIndices(this.store, this.columns(), this.filterModel());
  });

  readonly columnLayout = computed(() => buildColumnLayout(this.columns().map((c) => c.width)));

  readonly virtualRowCount = computed(() => this.displayIndices().length);

  readonly totalContentHeight = computed(() => Math.max(0, this.virtualRowCount()) * this.rowHeight);

  readonly visibleRowRange = computed(() =>
    visibleRowRange(
      this.scrollTop(),
      this.viewportBodyH(),
      this.rowHeight,
      this.virtualRowCount(),
      this.overscan,
    ),
  );

  readonly visibleColRange = computed(() =>
    visibleColumnRange(
      this.scrollLeft(),
      this.viewportBodyW(),
      this.columnLayout(),
      this.overscan,
      this.rowHeaderWidth,
    ),
  );

  readonly visibleRowSlots = computed(() => {
    const disp = this.displayIndices();
    const vr = this.visibleRowRange();
    const layout = this.columnLayout();
    if (vr.end < vr.start || !layout.widths.length) return [];
    const slots: {
      key: string;
      virtualIndex: number;
      top: number;
      physicalIndex: number;
    }[] = [];
    for (let i = vr.start; i <= vr.end; i++) {
      const physical = disp[i];
      if (physical === undefined) continue;
      slots.push({
        key: `vr-${i}`,
        virtualIndex: i,
        top: i * this.rowHeight,
        physicalIndex: physical,
      });
    }
    return slots;
  });

  readonly visibleColSlots = computed(() => {
    const layout = this.columnLayout();
    const cr = this.visibleColRange();
    if (cr.end < cr.start) return [];
    const slots: { colIndex: number; col: ColumnDef; left: number; width: number }[] = [];
    const cols = this.columns();
    for (let c = cr.start; c <= cr.end; c++) {
      const col = cols[c];
      if (!col) continue;
      slots.push({
        colIndex: c,
        col,
        left: layout.left[c] ?? 0,
        width: layout.widths[c] ?? 0,
      });
    }
    return slots;
  });

  /** Selection in virtual coordinates */
  readonly anchorRow = signal<number | null>(null);
  readonly anchorCol = signal<number | null>(null);
  readonly focusRow = signal<number | null>(null);
  readonly focusCol = signal<number | null>(null);

  readonly selectionRange = computed((): CellRange | null => {
    const ar = this.anchorRow();
    const ac = this.anchorCol();
    const fr = this.focusRow();
    const fc = this.focusCol();
    if (ar == null || ac == null || fr == null || fc == null) return null;
    return normalizeRange(ar, ac, fr, fc);
  });

  /** Inline / overlay edit */
  readonly editing = signal<{
    virtualRow: number;
    colIndex: number;
    physicalRow: number;
    draft: string;
  } | null>(null);

  readonly bodyRef = viewChild<ElementRef<HTMLElement>>('bodyViewport');
  readonly hostViewport = viewChild<ElementRef<HTMLElement>>('hostViewport');
  readonly cellEditInputRef = viewChild<ElementRef<HTMLInputElement>>('cellEditInput');

  constructor() {
    effect(() => {
      if (!this.editing()) return;
      const focusEditor = (): void => {
        const el = this.cellEditInputRef()?.nativeElement;
        if (!el) return;
        el.focus();
        const end = el.value.length;
        el.setSelectionRange(end, end);
      };
      queueMicrotask(() => {
        focusEditor();
        requestAnimationFrame(focusEditor);
      });
    });
  }

  readonly selectedPhysical = signal<Set<number>>(new Set());
  readonly expandedRowIds = signal<Set<string>>(new Set());

  readonly allVisibleSelected = computed(() => {
    const disp = this.displayIndices();
    if (!disp.length) return false;
    const s = this.selectedPhysical();
    return disp.every((p) => s.has(p));
  });

  readonly selectionSummary = computed(() => {
    const r = this.selectionRange();
    if (!r) return null;
    const rows = r.r1 - r.r0 + 1;
    const cols = r.c1 - r.c0 + 1;
    return { rows, cols, cells: rows * cols };
  });

  /** Computed overlay box — avoids calling a method from the template every CD cycle. */
  readonly selectionOverlayStyle = computed((): Record<string, string> => {
    const r = this.selectionRange();
    const layout = this.columnLayout();
    if (!r || r.r1 < r.r0 || r.c1 < r.c0) return { display: 'none' };
    const top = r.r0 * this.rowHeight;
    const height = (r.r1 - r.r0 + 1) * this.rowHeight;
    const o = this.rowHeaderWidth;
    const left = o + (layout.left[r.c0] ?? 0);
    const right = o + (layout.left[r.c1] ?? 0) + (layout.widths[r.c1] ?? 0);
    const width = right - left;
    return {
      display: 'block',
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
      height: `${height}px`,
    };
  });

  readonly groupSummary = computed(() => {
    void this.dataVersion();
    const g = this.groupByColId();
    if (!g) return null;
    const disp = this.displayIndices();
    const counts = new Map<string, number>();
    const cols = this.columns();
    const colIdx = cols.findIndex((c) => c.id === g);
    if (colIdx < 0) return null;
    for (const p of disp) {
      const v = String(this.store.getCell(p, g) ?? '');
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return { colId: g, counts: [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])) };
  });

  bump(): void {
    this.dataVersion.update((v) => v + 1);
  }

  physicalForVirtual(virtualRow: number): number | undefined {
    return this.displayIndices()[virtualRow];
  }

  getCellDisplay(physicalRow: number, col: ColumnDef): unknown {
    return this.store.getCell(physicalRow, col.id);
  }

  onBodyScroll(): void {
    if (this.scrollRafId !== null) {
      return;
    }
    this.scrollRafId = requestAnimationFrame(() => {
      this.scrollRafId = null;
      const el = this.bodyRef()?.nativeElement;
      if (!el) {
        return;
      }
      const sl = el.scrollLeft;
      const st = el.scrollTop;
      if (sl === this.scrollLeft() && st === this.scrollTop()) {
        return;
      }
      this.scrollLeft.set(sl);
      this.scrollTop.set(st);
    });
  }

  onGripDown(ev: MouseEvent, virtualFrom: number): void {
    ev.preventDefault();
    ev.stopPropagation();
    const from = virtualFrom;
    const onUp = (e: MouseEvent): void => {
      document.removeEventListener('mouseup', onUp);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest('[data-vr]');
      const to = row?.getAttribute('data-vr');
      if (to == null) return;
      const vTo = Number.parseInt(to, 10);
      if (Number.isNaN(vTo) || vTo === from) return;
      this.swapRowDrag(from, vTo);
    };
    document.addEventListener('mouseup', onUp);
  }

  selectCell(virtualRow: number, colIndex: number, extend: boolean): void {
    if (!extend) {
      this.anchorRow.set(virtualRow);
      this.anchorCol.set(colIndex);
    }
    this.focusRow.set(virtualRow);
    this.focusCol.set(colIndex);
  }

  onCellMouseDown(virtualRow: number, colIndex: number, ev: MouseEvent): void {
    if (ev.button !== 0) return;
    // mousedown runs before blur on the editor; commit first so draft is not lost (classic: blur commits).
    if (this.editing()) {
      this.commitEdit();
    }
    this.selectCell(virtualRow, colIndex, ev.shiftKey);
  }

  onCellDoubleClick(virtualRow: number, colIndex: number, physicalRow: number, ev: MouseEvent): void {
    ev.preventDefault();
    const col = this.columns()[colIndex];
    if (!col || !this.canEdit(physicalRow, col)) return;
    const raw = this.store.getCell(physicalRow, col.id);
    this.editing.set({
      virtualRow,
      colIndex,
      physicalRow,
      draft: raw === null || raw === undefined ? '' : String(raw),
    });
  }

  canEdit(physicalRow: number, col: ColumnDef): boolean {
    if (col.editable === false) return false;
    void physicalRow;
    return true;
  }

  commitEdit(): void {
    const e = this.editing();
    if (!e) return;
    const col = this.columns()[e.colIndex];
    if (!col) {
      this.editing.set(null);
      return;
    }
    const oldVal = this.store.getCell(e.physicalRow, col.id);
    let newVal: unknown = e.draft;
    if (col.type === 'number') newVal = Number(e.draft);
    else if (col.type === 'boolean') newVal = e.draft === 'true' || e.draft === '1' || e.draft.toLowerCase() === 'yes';
    this.undoStack.push({
      kind: 'patch',
      patches: [{ rowIndex: e.physicalRow, colId: col.id, oldValue: oldVal, newValue: newVal }],
    });
    this.store.setCell(e.physicalRow, col.id, newVal);
    this.editing.set(null);
    this.bump();
  }

  cancelEdit(): void {
    this.editing.set(null);
  }

  @HostListener('keydown', ['$event'])
  onKeyDown(ev: KeyboardEvent): void {
    if (this.editing()) {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        this.commitEdit();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        this.cancelEdit();
      }
      return;
    }

    const n = this.virtualRowCount();
    const nc = this.columns().length;
    let fr = this.focusRow() ?? 0;
    let fc = this.focusCol() ?? 0;
    const mod = ev.ctrlKey || ev.metaKey;

    if (mod && ev.key.toLowerCase() === 'c') {
      ev.preventDefault();
      this.copySelection();
      return;
    }
    if (mod && ev.key.toLowerCase() === 'v') {
      ev.preventDefault();
      void this.pasteFromClipboard();
      return;
    }
    if (mod && ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
      ev.preventDefault();
      if (this.undoStack.undo(this.store, this.columns())) this.bump();
      return;
    }
    if ((mod && ev.key.toLowerCase() === 'y') || (mod && ev.shiftKey && ev.key.toLowerCase() === 'z')) {
      ev.preventDefault();
      if (this.undoStack.redo(this.store, this.columns())) this.bump();
      return;
    }

    if (this.focusRow() == null || this.focusCol() == null) {
      if (n > 0 && nc > 0) this.moveFocus(0, 0);
      return;
    }
    fr = this.focusRow()!;
    fc = this.focusCol()!;

    if (ev.shiftKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
      ev.preventDefault();
      if (ev.key === 'ArrowUp' && fr > 0) this.focusRow.set(fr - 1);
      else if (ev.key === 'ArrowDown' && fr < n - 1) this.focusRow.set(fr + 1);
      else if (ev.key === 'ArrowLeft' && fc > 0) this.focusCol.set(fc - 1);
      else if (ev.key === 'ArrowRight' && fc < nc - 1) this.focusCol.set(fc + 1);
      this.syncScroll();
      return;
    }

    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      this.moveFocus(Math.max(0, fr - 1), fc);
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      this.moveFocus(Math.min(n - 1, fr + 1), fc);
    } else if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      this.moveFocus(fr, Math.max(0, fc - 1));
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      this.moveFocus(fr, Math.min(nc - 1, fc + 1));
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      if (ev.shiftKey) {
        if (fc > 0) this.moveFocus(fr, fc - 1);
        else if (fr > 0) this.moveFocus(fr - 1, nc - 1);
      } else {
        if (fc < nc - 1) this.moveFocus(fr, fc + 1);
        else if (fr < n - 1) this.moveFocus(fr + 1, 0);
      }
    }
  }

  private moveFocus(virtualRow: number, colIndex: number): void {
    this.anchorRow.set(virtualRow);
    this.anchorCol.set(colIndex);
    this.focusRow.set(virtualRow);
    this.focusCol.set(colIndex);
    this.syncScroll();
  }

  private syncScroll(): void {
    const fr = this.focusRow();
    const fc = this.focusCol();
    if (fr == null || fc == null) return;
    const body = this.bodyRef()?.nativeElement;
    if (!body) return;
    const layout = this.columnLayout();
    const st = scrollRowIntoView(fr, this.rowHeight, this.viewportBodyH()).scrollTop;
    const sl = scrollColumnIntoView(fc, layout, this.viewportBodyW(), this.rowHeaderWidth).scrollLeft;
    body.scrollTop = st;
    body.scrollLeft = sl;
    this.scrollTop.set(st);
    this.scrollLeft.set(sl);
  }

  copySelection(): void {
    const r = this.selectionRange();
    if (!r) return;
    const cols = this.columns();
    const disp = this.displayIndices();
    const text = selectionToTsv(
      (vr, c) => {
        const p = disp[vr];
        const col = cols[c];
        if (p === undefined || !col) return '';
        const v = this.store.getCell(p, col.id);
        return formatCellValue(v, col).text;
      },
      r.r0,
      r.r1,
      r.c0,
      r.c1,
    );
    void navigator.clipboard.writeText(text);
  }

  async pasteFromClipboard(): Promise<void> {
    const fr = this.focusRow();
    const fc = this.focusCol();
    if (fr == null || fc == null) return;
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      return;
    }
    const grid = parseTsv(text.trim());
    if (!grid.length) return;
    const cols = this.columns();
    const disp = this.displayIndices();
    const patches: { rowIndex: number; colId: string; oldValue: unknown; newValue: unknown }[] = [];
    for (let ri = 0; ri < grid.length; ri++) {
      const vr = fr + ri;
      const physical = disp[vr];
      if (physical === undefined) break;
      const rowCells = grid[ri];
      if (!rowCells) continue;
      for (let ci = 0; ci < rowCells.length; ci++) {
        const colIndex = fc + ci;
        const col = cols[colIndex];
        if (!col) break;
        const oldVal = this.store.getCell(physical, col.id);
        let newVal: unknown = rowCells[ci];
        if (col.type === 'number') newVal = Number(newVal);
        if (col.type === 'boolean') newVal = newVal === 'Yes' || newVal === 'true';
        patches.push({ rowIndex: physical, colId: col.id, oldValue: oldVal, newValue: newVal });
        this.store.setCell(physical, col.id, newVal);
      }
    }
    if (patches.length) {
      this.undoStack.push({ kind: 'patch', patches });
      this.bump();
    }
  }

  fillDown(): void {
    const r = this.selectionRange();
    if (!r || r.r0 === r.r1) return;
    const cols = this.columns();
    const disp = this.displayIndices();
    const patches: { rowIndex: number; colId: string; oldValue: unknown; newValue: unknown }[] = [];
    for (let c = r.c0; c <= r.c1; c++) {
      const col = cols[c];
      if (!col) continue;
      const topP = disp[r.r0];
      if (topP === undefined) continue;
      const src = this.store.getCell(topP, col.id);
      for (let vr = r.r0 + 1; vr <= r.r1; vr++) {
        const p = disp[vr];
        if (p === undefined) continue;
        const oldVal = this.store.getCell(p, col.id);
        patches.push({ rowIndex: p, colId: col.id, oldValue: oldVal, newValue: src });
        this.store.setCell(p, col.id, src);
      }
    }
    if (patches.length) {
      this.undoStack.push({ kind: 'patch', patches });
      this.bump();
    }
  }

  applySort(colId: string): void {
    const cur = this.sortModel();
    const next: SortModelEntry[] = [{ colId, dir: cur[0]?.colId === colId && cur[0]?.dir === 'asc' ? 'desc' : 'asc' }];
    this.sortModel.set(next);
    sortRowIds(this.store, this.columns(), next);
    this.bump();
  }

  setFilter(colId: string, q: string): void {
    this.filterModel.update((m) => ({ text: { ...m.text, [colId]: q } }));
  }

  simulateSave(): void {
    this.saveState.set('saving');
    this.conflictHint.set(null);
    window.setTimeout(() => {
      this.saveState.set('saved');
      window.setTimeout(() => this.saveState.set('idle'), 1600);
    }, 600);
  }

  simulateConflict(): void {
    this.conflictHint.set('Server version newer — refresh or overwrite.');
    this.saveState.set('error');
  }

  isRowSelected(physical: number): boolean {
    return this.selectedPhysical().has(physical);
  }

  toggleRowCheckbox(physical: number, checked: boolean): void {
    this.selectedPhysical.update((prev) => {
      const next = new Set(prev);
      if (checked) next.add(physical);
      else next.delete(physical);
      return next;
    });
  }

  toggleSelectAllVisible(checked: boolean): void {
    const disp = this.displayIndices();
    if (checked) {
      this.selectedPhysical.set(new Set(disp));
    } else {
      this.selectedPhysical.set(new Set());
    }
  }

  toggleExpandRow(physical: number): void {
    const id = this.store.getRowId(physical);
    if (!id) return;
    this.expandedRowIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  isRowExpanded(physical: number): boolean {
    const id = this.store.getRowId(physical);
    return id ? this.expandedRowIds().has(id) : false;
  }

  swapRowDrag(virtualA: number, virtualB: number): void {
    const disp = this.displayIndices();
    const pa = disp[virtualA];
    const pb = disp[virtualB];
    if (pa === undefined || pb === undefined) return;
    this.store.swapRows(pa, pb);
    this.bump();
  }

  addRow(): void {
    const cols = this.columns();
    const rec: Record<string, unknown> = {};
    for (const c of cols) {
      if (c.type === 'enum' && c.enumOptions?.length) {
        rec[c.id] = c.enumOptions[0]!;
      } else if (c.type === 'number') {
        rec[c.id] = 0;
      } else if (c.type === 'boolean') {
        rec[c.id] = false;
      } else if (c.id === 'id') {
        rec[c.id] = `RK-new-${Date.now()}`;
      } else {
        rec[c.id] = '';
      }
    }
    const id = `row-new-${Date.now()}`;
    this.store.insertRow(this.store.rowCount, id, rec);
    this.bump();
  }

  duplicateFocusedRow(): void {
    const fr = this.focusRow();
    if (fr == null) return;
    const p = this.displayIndices()[fr];
    if (p === undefined) return;
    this.store.duplicateRow(p, this.columns());
    this.bump();
  }

  deleteFocusedRow(): void {
    const fr = this.focusRow();
    if (fr == null) return;
    const p = this.displayIndices()[fr];
    if (p === undefined) return;
    this.store.deleteRow(p);
    this.anchorRow.set(null);
    this.focusRow.set(null);
    this.bump();
  }

  isInSelection(virtualRow: number, colIndex: number): boolean {
    const rng = this.selectionRange();
    if (!rng) return false;
    return virtualRow >= rng.r0 && virtualRow <= rng.r1 && colIndex >= rng.c0 && colIndex <= rng.c1;
  }

  onDraftChange(v: string): void {
    const e = this.editing();
    if (e) this.editing.set({ ...e, draft: v });
  }

  resizeColumn(colIndex: number, ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    const startX = ev.clientX;
    const cols = [...this.columns()];
    const startW = cols[colIndex]?.width ?? 80;

    const onMove = (e: MouseEvent): void => {
      const d = e.clientX - startX;
      const w = Math.max(48, Math.min(480, startW + d));
      cols[colIndex] = { ...cols[colIndex]!, width: w };
      this.columns.set(cols);
    };
    const onUp = (): void => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  onResizeHost(ev: ResizeObserverEntry[]): void {
    const cr = ev[0]?.contentRect;
    if (!cr) return;
    const nextW = Math.max(200, Math.round(cr.width - this.rowHeaderWidth));
    const nextH = Math.max(120, Math.round(cr.height - this.resizeHeaderReservePx));
    if (nextW === this.viewportBodyW() && nextH === this.viewportBodyH()) {
      return;
    }
    this.viewportBodyW.set(nextW);
    this.viewportBodyH.set(nextH);
  }

  ngAfterViewInit(): void {
    const el = this.hostViewport()?.nativeElement;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width - this.rowHeaderWidth));
    const h = Math.max(120, Math.round(rect.height - this.resizeHeaderReservePx));
    this.viewportBodyW.set(w);
    this.viewportBodyH.set(h);
    this.resizeObs = new ResizeObserver((entries) => this.onResizeHost(entries));
    this.resizeObs.observe(el);
  }

  ngOnDestroy(): void {
    if (this.scrollRafId !== null) {
      cancelAnimationFrame(this.scrollRafId);
      this.scrollRafId = null;
    }
    this.resizeObs?.disconnect();
  }
}
