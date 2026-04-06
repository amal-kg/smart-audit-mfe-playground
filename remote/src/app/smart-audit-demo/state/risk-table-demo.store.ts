import { computed, Injectable, signal } from '@angular/core';
import type {
  MainGroupByColumnId,
  MainRowData,
  NestedSectionId,
  RiskTablePageConfig,
  RowData,
} from '../models/risk-table.models';
import { DEMO_OPTIONS_POOL } from '../mock-api/risk-table.options';
import { DEMO_RISK_TABLE_PAGE, createEmptyMainRow } from '../mock-api/risk-table.data';
import { NESTED_SECTION_TEMPLATES } from '../mock-api/risk-table.schema';
import { emptyValuesForSchema } from '../utils/risk-table.values';
import { rowMatchesSearch } from '../utils/risk-table.search';

function clonePage(): RiskTablePageConfig {
  return structuredClone(DEMO_RISK_TABLE_PAGE);
}

@Injectable()
export class RiskTableDemoStore {
  readonly optionsPool = DEMO_OPTIONS_POOL;

  private readonly _page = signal<RiskTablePageConfig>(clonePage());
  readonly page = this._page.asReadonly();

  readonly mainRows = signal<MainRowData[]>(clonePage().mainRows);

  readonly mainSearch = signal('');
  readonly mainSelectedIds = signal<Record<string, boolean>>({});
  readonly expandedMainRowIds = signal<Record<string, boolean>>({});

  /** When set, the main grid is rendered as separate tables per distinct column value. */
  readonly mainGroupBy = signal<MainGroupByColumnId | null>(null);

  setMainGroupBy(column: MainGroupByColumnId | null): void {
    this.mainGroupBy.set(column);
  }

  /**
   * Per main row: vertical order of nested section panels (sub-tables). Defaults follow
   * `nestedSectionTemplates` until the user reorders.
   */
  readonly nestedSectionOrder = signal<Record<string, NestedSectionId[]>>({});

  /**
   * When a main row is expanded, only `subRisks` is open by default; others collapsed.
   * User can toggle sections via `setNestedSectionPanelOpen`.
   */
  readonly nestedSectionPanelOpen = signal<
    Record<string, Partial<Record<NestedSectionId, boolean>>>
  >({});

  /** `${mainRowId}:${sectionId}` -> search query */
  readonly sectionSearch = signal<Record<string, string>>({});

  /** Nested selection: `${mainRowId}:${sectionId}` -> rowId -> selected */
  readonly nestedSelectedIds = signal<Record<string, Record<string, boolean>>>({});

  readonly activeEdit = signal<{ scope: 'main' | 'nested'; mainRowId: string; rowId: string; columnId: string; sectionId?: NestedSectionId } | null>(null);

  readonly filteredMainRows = computed(() => {
    const q = this.mainSearch().trim().toLowerCase();
    const rows = this.mainRows();
    if (!q) return rows;
    return rows.filter((r) => rowMatchesSearch(r.values, q));
  });

  readonly showingMainCount = computed(() => this.filteredMainRows().length);

  setMainSearch(query: string): void {
    this.mainSearch.set(query);
  }

  setSectionSearch(mainRowId: string, sectionId: NestedSectionId, query: string): void {
    const key = sectionKey(mainRowId, sectionId);
    this.sectionSearch.update((m) => ({ ...m, [key]: query }));
  }

  getSectionSearch(mainRowId: string, sectionId: NestedSectionId): string {
    return this.sectionSearch()[sectionKey(mainRowId, sectionId)] ?? '';
  }

  toggleExpandMainRow(rowId: string): void {
    this.expandedMainRowIds.update((m) => {
      const opening = !m[rowId];
      if (opening) {
        this.ensureMainRowNestedState(rowId);
      }
      return { ...m, [rowId]: opening };
    });
  }

  /** Opens a main row (idempotent) and ensures nested section defaults exist. */
  expandMainRow(rowId: string): void {
    this.ensureMainRowNestedState(rowId);
    this.expandedMainRowIds.update((m) => ({ ...m, [rowId]: true }));
  }

  /** Ordered section ids for a main row (for rendering nested panels). */
  nestedSectionOrderFor(mainRowId: string): NestedSectionId[] {
    const custom = this.nestedSectionOrder()[mainRowId];
    if (custom) return custom;
    return this._page().nestedSectionTemplates.map((s) => s.id);
  }

  /** Move a nested section panel next to another within the same main row. */
  reorderNestedSections(
    mainRowId: string,
    draggedSectionId: NestedSectionId,
    targetSectionId: NestedSectionId,
    place: 'before' | 'after',
  ): void {
    if (draggedSectionId === targetSectionId) return;
    this.nestedSectionOrder.update((m) => {
      const fallback = this._page().nestedSectionTemplates.map((s) => s.id);
      const order = [...(m[mainRowId] ?? fallback)];
      const from = order.indexOf(draggedSectionId);
      const targetIdx = order.indexOf(targetSectionId);
      if (from < 0 || targetIdx < 0) return m;
      const [item] = order.splice(from, 1);
      let insertAt = order.indexOf(targetSectionId);
      if (place === 'after') insertAt += 1;
      order.splice(insertAt, 0, item);
      return { ...m, [mainRowId]: order };
    });
  }

  isNestedSectionPanelOpen(mainRowId: string, sectionId: NestedSectionId): boolean {
    return this.nestedSectionPanelOpen()[mainRowId]?.[sectionId] === true;
  }

  setNestedSectionPanelOpen(
    mainRowId: string,
    sectionId: NestedSectionId,
    open: boolean,
  ): void {
    this.nestedSectionPanelOpen.update((m) => ({
      ...m,
      [mainRowId]: { ...(m[mainRowId] ?? {}), [sectionId]: open },
    }));
  }

  isMainRowExpanded(rowId: string): boolean {
    return !!this.expandedMainRowIds()[rowId];
  }

  setActiveEdit(
    edit: {
      scope: 'main' | 'nested';
      mainRowId: string;
      rowId: string;
      columnId: string;
      sectionId?: NestedSectionId;
    } | null,
  ): void {
    this.activeEdit.set(edit);
  }

  updateMainCell(rowId: string, columnId: string, value: unknown): void {
    this.mainRows.update((rows) =>
      rows.map((r) =>
        r.id === rowId ? { ...r, values: { ...r.values, [columnId]: value } } : r,
      ),
    );
  }

  updateNestedCell(
    mainRowId: string,
    sectionId: NestedSectionId,
    nestedRowId: string,
    columnId: string,
    value: unknown,
  ): void {
    this.mainRows.update((rows) =>
      rows.map((r) => {
        if (r.id !== mainRowId || !r.nested?.[sectionId]) return r;
        const section = r.nested[sectionId]!;
        return {
          ...r,
          nested: {
            ...r.nested,
            [sectionId]: {
              ...section,
              rows: section.rows.map((nr) =>
                nr.id === nestedRowId
                  ? { ...nr, values: { ...nr.values, [columnId]: value } }
                  : nr,
              ),
            },
          },
        };
      }),
    );
  }

  addMainRow(
    valueOverrides?: Partial<Record<string, unknown>>,
    opts?: { focusColumnId?: string },
  ): void {
    const empty = createEmptyMainRow();
    if (valueOverrides) {
      empty.values = { ...empty.values, ...valueOverrides };
    }
    const id = empty.id;
    this.mainRows.update((rows) => [...rows, empty]);
    const focusCol = opts?.focusColumnId;
    if (focusCol) {
      queueMicrotask(() =>
        this.setActiveEdit({
          scope: 'main',
          mainRowId: id,
          rowId: id,
          columnId: focusCol,
        }),
      );
    }
  }

  /** Select or clear selection for a specific set of main row ids (e.g. one group). */
  selectMainRowIds(ids: string[], selected: boolean): void {
    this.mainSelectedIds.update((m) => {
      const next = { ...m };
      for (const id of ids) next[id] = selected;
      return next;
    });
  }

  /** Move `draggedId` next to `targetId` (`before` = insert before target row, `after` = after). */
  reorderMainRows(draggedId: string, targetId: string, place: 'before' | 'after'): void {
    if (draggedId === targetId) return;
    this.mainRows.update((rows) => {
      const next = [...rows];
      const from = next.findIndex((r) => r.id === draggedId);
      if (from < 0) return rows;
      const [moved] = next.splice(from, 1);
      let insertAt = next.findIndex((r) => r.id === targetId);
      if (insertAt < 0) return rows;
      if (place === 'after') insertAt += 1;
      next.splice(insertAt, 0, moved);
      return next;
    });
  }

  reorderNestedRows(
    mainRowId: string,
    sectionId: NestedSectionId,
    draggedId: string,
    targetId: string,
    place: 'before' | 'after',
  ): void {
    if (draggedId === targetId) return;
    this.mainRows.update((rows) =>
      rows.map((r) => {
        if (r.id !== mainRowId || !r.nested?.[sectionId]) return r;
        const section = r.nested[sectionId]!;
        const list = [...section.rows];
        const from = list.findIndex((x) => x.id === draggedId);
        if (from < 0) return r;
        const [moved] = list.splice(from, 1);
        let insertAt = list.findIndex((x) => x.id === targetId);
        if (insertAt < 0) return r;
        if (place === 'after') insertAt += 1;
        list.splice(insertAt, 0, moved);
        return {
          ...r,
          nested: {
            ...r.nested,
            [sectionId]: { ...section, rows: list },
          },
        };
      }),
    );
  }

  /**
   * Move a nested row (currently supported from `subRisks`) into the main table,
   * inserting it before/after a target main row.
   */
  moveNestedRowToMain(
    mainRowId: string,
    sectionId: NestedSectionId,
    draggedId: string,
    targetMainRowId: string,
    place: 'before' | 'after',
  ): void {
    if (sectionId !== 'subRisks') return;
    this.mainRows.update((rows) => {
      const sourceMainIdx = rows.findIndex((r) => r.id === mainRowId);
      if (sourceMainIdx < 0) return rows;
      const sourceMain = rows[sourceMainIdx];
      const section = sourceMain.nested?.[sectionId];
      if (!section) return rows;

      const nestedIdx = section.rows.findIndex((x) => x.id === draggedId);
      const targetIdx = rows.findIndex((r) => r.id === targetMainRowId);
      if (nestedIdx < 0 || targetIdx < 0) return rows;

      const [moved] = section.rows.slice(nestedIdx, nestedIdx + 1);
      const nextRows = [...rows];

      // Remove from nested list.
      const nextNestedRows = section.rows.filter((x) => x.id !== draggedId);
      nextRows[sourceMainIdx] = {
        ...sourceMain,
        nested: {
          ...sourceMain.nested,
          [sectionId]: { ...section, rows: nextNestedRows },
        },
      };

      // Insert into main list as a standard main row shape.
      const asMain: MainRowData = {
        id: moved.id,
        values: { ...moved.values },
      };
      let insertAt = nextRows.findIndex((r) => r.id === targetMainRowId);
      if (insertAt < 0) return rows;
      if (place === 'after') insertAt += 1;
      nextRows.splice(insertAt, 0, asMain);
      return nextRows;
    });
  }

  addNestedRow(mainRowId: string, sectionId: NestedSectionId): string | null {
    const template = NESTED_SECTION_TEMPLATES.find((t) => t.id === sectionId);
    if (!template) return null;
    const newRow: RowData = {
      id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      values: emptyValuesForSchema(template.schema),
    };
    this.mainRows.update((rows) =>
      rows.map((r) => {
        if (r.id !== mainRowId) return r;
        const existing = r.nested?.[sectionId];
        const schema = template.schema;
        const nextRows = [...(existing?.rows ?? []), newRow];
        const nestedSlice = {
          ...(r.nested ?? {}),
          [sectionId]: { schema, rows: nextRows },
        };
        return { ...r, nested: nestedSlice };
      }),
    );
    return newRow.id;
  }

  toggleSelectMainRow(rowId: string, selected: boolean): void {
    this.mainSelectedIds.update((m) => ({ ...m, [rowId]: selected }));
  }

  selectAllVisibleMain(selected: boolean): void {
    const ids = this.filteredMainRows().map((r) => r.id);
    this.mainSelectedIds.update((m) => {
      const next = { ...m };
      for (const id of ids) next[id] = selected;
      return next;
    });
  }

  isAllVisibleMainSelected(): boolean {
    const visible = this.filteredMainRows();
    if (visible.length === 0) return false;
    const sel = this.mainSelectedIds();
    return visible.every((r) => sel[r.id]);
  }

  toggleSelectNested(
    mainRowId: string,
    sectionId: NestedSectionId,
    nestedRowId: string,
    selected: boolean,
  ): void {
    const key = sectionKey(mainRowId, sectionId);
    this.nestedSelectedIds.update((outer) => {
      const inner = { ...(outer[key] ?? {}) };
      inner[nestedRowId] = selected;
      return { ...outer, [key]: inner };
    });
  }

  selectAllNestedVisible(
    mainRowId: string,
    sectionId: NestedSectionId,
    visibleRowIds: string[],
    selected: boolean,
  ): void {
    const key = sectionKey(mainRowId, sectionId);
    this.nestedSelectedIds.update((outer) => {
      const inner = { ...(outer[key] ?? {}) };
      for (const id of visibleRowIds) inner[id] = selected;
      return { ...outer, [key]: inner };
    });
  }

  nestedSelectionMap(mainRowId: string, sectionId: NestedSectionId): Record<string, boolean> {
    return this.nestedSelectedIds()[sectionKey(mainRowId, sectionId)] ?? {};
  }

  filteredNestedRows(mainRowId: string, sectionId: NestedSectionId): RowData[] {
    const main = this.mainRows().find((r) => r.id === mainRowId);
    const section = main?.nested?.[sectionId];
    if (!section) return [];
    const q = this.getSectionSearch(mainRowId, sectionId).trim().toLowerCase();
    if (!q) return section.rows;
    return section.rows.filter((r) => rowMatchesSearch(r.values, q));
  }

  nestedShowingCount(mainRowId: string, sectionId: NestedSectionId): number {
    return this.filteredNestedRows(mainRowId, sectionId).length;
  }

  nestedTotalRows(mainRowId: string, sectionId: NestedSectionId): number {
    const main = this.mainRows().find((r) => r.id === mainRowId);
    return main?.nested?.[sectionId]?.rows.length ?? 0;
  }

  isNestedAllSelected(mainRowId: string, sectionId: NestedSectionId): boolean {
    const rows = this.filteredNestedRows(mainRowId, sectionId);
    if (rows.length === 0) return false;
    const map = this.nestedSelectionMap(mainRowId, sectionId);
    return rows.every((r) => !!map[r.id]);
  }

  isNestedSomeSelected(mainRowId: string, sectionId: NestedSectionId): boolean {
    const rows = this.filteredNestedRows(mainRowId, sectionId);
    const map = this.nestedSelectionMap(mainRowId, sectionId);
    return rows.some((r) => !!map[r.id]);
  }

  private ensureMainRowNestedState(rowId: string): void {
    this.nestedSectionOrder.update((ord) => {
      if (ord[rowId]) return ord;
      const ids = this._page().nestedSectionTemplates.map((s) => s.id);
      return { ...ord, [rowId]: [...ids] };
    });
    this.nestedSectionPanelOpen.update((s) => ({
      ...s,
      [rowId]: {
        subRisks: s[rowId]?.subRisks ?? true,
        controls: s[rowId]?.controls ?? false,
        mitigationPlan: s[rowId]?.mitigationPlan ?? false,
        cause: s[rowId]?.cause ?? false,
      },
    }));
  }
}

function sectionKey(mainRowId: string, sectionId: NestedSectionId): string {
  return `${mainRowId}:${sectionId}`;
}
