import { computed, Injectable, signal } from '@angular/core';
import {
  level3ParentKey,
  type Level3SectionId,
  type MainGroupByColumnId,
  type MainRowData,
  type NestedSectionId,
  type RiskTablePageConfig,
  type RowData,
} from '../models/risk-table.models';
import { DEMO_OPTIONS_POOL } from '../mock-api/risk-table.options';
import {
  buildRiskTablePageConfig,
  DEMO_RISK_TABLE_PAGE,
  type DemoEmbeddedRowCounts,
  createEmptyMainRow,
} from '../mock-api/risk-table.data';
import { LEVEL3_SECTION_TEMPLATES, NESTED_SECTION_TEMPLATES } from '../mock-api/risk-table.schema';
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

  readonly activeEdit = signal<{
    scope: 'main' | 'nested';
    mainRowId: string;
    rowId: string;
    columnId: string;
    sectionId?: NestedSectionId;
    /** When set, editing a cell in a level-3 table under this level-2 row */
    parentNestedRowId?: string;
    level3SectionId?: Level3SectionId;
  } | null>(null);

  /**
   * Level-3 stack visible when a level-2 row is expanded (`level3ParentKey` → open).
   */
  readonly expandedLevel3Parents = signal<Record<string, boolean>>({});

  readonly level3NestedSectionOrder = signal<Record<string, Level3SectionId[]>>({});

  readonly level3NestedSectionPanelOpen = signal<
    Record<string, Partial<Record<Level3SectionId, boolean>>>
  >({});

  /** `${parentKey}:${level3SectionId}` → search query */
  readonly level3SectionSearch = signal<Record<string, string>>({});

  /** `${parentKey}:${level3SectionId}` → rowId → selected */
  readonly level3NestedSelectedIds = signal<Record<string, Record<string, boolean>>>({});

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

  /**
   * Regenerate embedded mock data (main row count + first main row nested sizes). Used when the
   * demo runs without `riskTableApiBaseUrl`.
   */
  applyEmbeddedDemoRowCounts(counts: DemoEmbeddedRowCounts): void {
    const page = buildRiskTablePageConfig(counts.mainRows, {
      innerRowsPerSection: counts.innerRowsPerSection,
      level3RowsPerDetail: counts.level3RowsPerDetail,
    });
    this.hydrateFromRemote(page);
  }

  /**
   * Replace page + main rows from remote API (e.g. after GET /api/risk-table/page).
   * Resets selection, expand, and nested UI state.
   */
  hydrateFromRemote(page: RiskTablePageConfig): void {
    const clone = structuredClone(page);
    this._page.set(clone);
    this.mainRows.set(clone.mainRows);
    this.mainSearch.set('');
    this.mainSelectedIds.set({});
    this.expandedMainRowIds.set({});
    this.mainGroupBy.set(null);
    this.nestedSectionOrder.set({});
    this.nestedSectionPanelOpen.set({});
    this.sectionSearch.set({});
    this.nestedSelectedIds.set({});
    this.activeEdit.set(null);
    this.expandedLevel3Parents.set({});
    this.level3NestedSectionOrder.set({});
    this.level3NestedSectionPanelOpen.set({});
    this.level3SectionSearch.set({});
    this.level3NestedSelectedIds.set({});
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
        if (this.mainRows().length >= 200) {
          return { [rowId]: true };
        }
      }
      return { ...m, [rowId]: opening };
    });
  }

  /** Opens a main row (idempotent) and ensures nested section defaults exist. */
  expandMainRow(rowId: string): void {
    this.ensureMainRowNestedState(rowId);
    if (this.mainRows().length >= 200) {
      this.expandedMainRowIds.set({ [rowId]: true });
    } else {
      this.expandedMainRowIds.update((m) => ({ ...m, [rowId]: true }));
    }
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
      parentNestedRowId?: string;
      level3SectionId?: Level3SectionId;
    } | null,
  ): void {
    this.activeEdit.set(edit);
  }

  toggleExpandLevel3Parent(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    nestedRowId: string,
  ): void {
    const key = level3ParentKey(mainRowId, level2SectionId, nestedRowId);
    const opening = !this.expandedLevel3Parents()[key];
    if (opening) {
      this.ensureLevel3NestedState(key);
      const main = this.mainRows().find((r) => r.id === mainRowId);
      const section = main?.nested?.[level2SectionId];
      const n = section?.rows.length ?? 0;
      if (n >= 200 && section) {
        this.expandedLevel3Parents.update((prev) => {
          const next: Record<string, boolean> = { ...prev };
          for (const row of section.rows) {
            const k = level3ParentKey(mainRowId, level2SectionId, row.id);
            if (k !== key) {
              delete next[k];
            }
          }
          next[key] = true;
          return next;
        });
        return;
      }
    }
    this.expandedLevel3Parents.update((m) => ({ ...m, [key]: opening }));
  }

  isLevel3ParentExpanded(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    nestedRowId: string,
  ): boolean {
    const key = level3ParentKey(mainRowId, level2SectionId, nestedRowId);
    return !!this.expandedLevel3Parents()[key];
  }

  /** Per-row expanded flags for the level-2 `DynamicRiskTable` expand column. */
  level2NestedExpandedMap(
    mainRowId: string,
    level2SectionId: NestedSectionId,
  ): Record<string, boolean> {
    const main = this.mainRows().find((r) => r.id === mainRowId);
    const section = main?.nested?.[level2SectionId];
    if (!section) return {};
    const raw = this.expandedLevel3Parents();
    const out: Record<string, boolean> = {};
    for (const r of section.rows) {
      out[r.id] = !!raw[level3ParentKey(mainRowId, level2SectionId, r.id)];
    }
    return out;
  }

  nestedSectionOrderForLevel3(parentKey: string): Level3SectionId[] {
    const custom = this.level3NestedSectionOrder()[parentKey];
    if (custom) return custom;
    return LEVEL3_SECTION_TEMPLATES.map((s) => s.id);
  }

  isNestedSectionPanelOpenLevel3(
    parentKey: string,
    sectionId: Level3SectionId,
  ): boolean {
    return this.level3NestedSectionPanelOpen()[parentKey]?.[sectionId] === true;
  }

  setNestedSectionPanelOpenLevel3(
    parentKey: string,
    sectionId: Level3SectionId,
    open: boolean,
  ): void {
    this.level3NestedSectionPanelOpen.update((m) => ({
      ...m,
      [parentKey]: { ...(m[parentKey] ?? {}), [sectionId]: open },
    }));
  }

  setLevel3SectionSearch(
    parentKey: string,
    level3SectionId: Level3SectionId,
    query: string,
  ): void {
    const k = `${parentKey}:${level3SectionId}`;
    this.level3SectionSearch.update((m) => ({ ...m, [k]: query }));
  }

  getLevel3SectionSearch(parentKey: string, level3SectionId: Level3SectionId): string {
    return this.level3SectionSearch()[`${parentKey}:${level3SectionId}`] ?? '';
  }

  filteredLevel3Rows(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
  ): RowData[] {
    const main = this.mainRows().find((r) => r.id === mainRowId);
    const l2 = main?.nested?.[level2SectionId];
    const parentRow = l2?.rows.find((x) => x.id === parentNestedRowId);
    const l3 = parentRow?.nested?.[level3SectionId];
    if (!l3) return [];
    const q = this.getLevel3SectionSearch(
      level3ParentKey(mainRowId, level2SectionId, parentNestedRowId),
      level3SectionId,
    )
      .trim()
      .toLowerCase();
    if (!q) return l3.rows;
    return l3.rows.filter((r) => rowMatchesSearch(r.values, q));
  }

  nestedShowingCountLevel3(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
  ): number {
    return this.filteredLevel3Rows(
      mainRowId,
      level2SectionId,
      parentNestedRowId,
      level3SectionId,
    ).length;
  }

  nestedTotalRowsLevel3(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
  ): number {
    const main = this.mainRows().find((r) => r.id === mainRowId);
    const l2 = main?.nested?.[level2SectionId];
    const parentRow = l2?.rows.find((x) => x.id === parentNestedRowId);
    return parentRow?.nested?.[level3SectionId]?.rows.length ?? 0;
  }

  nestedSelectionMapLevel3(
    parentKey: string,
    level3SectionId: Level3SectionId,
  ): Record<string, boolean> {
    const k = `${parentKey}:${level3SectionId}`;
    return this.level3NestedSelectedIds()[k] ?? {};
  }

  toggleSelectLevel3(
    parentKey: string,
    level3SectionId: Level3SectionId,
    rowId: string,
    selected: boolean,
  ): void {
    const k = `${parentKey}:${level3SectionId}`;
    this.level3NestedSelectedIds.update((outer) => {
      const inner = { ...(outer[k] ?? {}) };
      inner[rowId] = selected;
      return { ...outer, [k]: inner };
    });
  }

  selectAllLevel3Visible(
    parentKey: string,
    level3SectionId: Level3SectionId,
    visibleRowIds: string[],
    selected: boolean,
  ): void {
    const k = `${parentKey}:${level3SectionId}`;
    this.level3NestedSelectedIds.update((outer) => {
      const inner = { ...(outer[k] ?? {}) };
      for (const id of visibleRowIds) inner[id] = selected;
      return { ...outer, [k]: inner };
    });
  }

  isLevel3AllSelected(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
  ): boolean {
    const rows = this.filteredLevel3Rows(
      mainRowId,
      level2SectionId,
      parentNestedRowId,
      level3SectionId,
    );
    if (rows.length === 0) return false;
    const parentKey = level3ParentKey(mainRowId, level2SectionId, parentNestedRowId);
    const map = this.nestedSelectionMapLevel3(parentKey, level3SectionId);
    return rows.every((r) => !!map[r.id]);
  }

  updateLevel3Cell(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
    rowId: string,
    columnId: string,
    value: unknown,
  ): void {
    this.mainRows.update((rows) =>
      rows.map((r) => {
        if (r.id !== mainRowId || !r.nested?.[level2SectionId]) return r;
        const section = r.nested[level2SectionId]!;
        return {
          ...r,
          nested: {
            ...r.nested,
            [level2SectionId]: {
              ...section,
              rows: section.rows.map((nr) => {
                if (nr.id !== parentNestedRowId) return nr;
                const l3 = nr.nested?.[level3SectionId];
                if (!l3) return nr;
                return {
                  ...nr,
                  nested: {
                    ...nr.nested,
                    [level3SectionId]: {
                      ...l3,
                      rows: l3.rows.map((lr) =>
                        lr.id === rowId
                          ? { ...lr, values: { ...lr.values, [columnId]: value } }
                          : lr,
                      ),
                    },
                  },
                };
              }),
            },
          },
        };
      }),
    );
  }

  addLevel3Row(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
  ): string | null {
    const template = LEVEL3_SECTION_TEMPLATES.find((t) => t.id === level3SectionId);
    if (!template) return null;
    const newRow: RowData = {
      id: `l3-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      values: emptyValuesForSchema(template.schema),
    };
    this.mainRows.update((rows) =>
      rows.map((r) => {
        if (r.id !== mainRowId || !r.nested?.[level2SectionId]) return r;
        const section = r.nested[level2SectionId]!;
        return {
          ...r,
          nested: {
            ...r.nested,
            [level2SectionId]: {
              ...section,
              rows: section.rows.map((nr) => {
                if (nr.id !== parentNestedRowId) return nr;
                const schema = template.schema;
                const existing = nr.nested?.[level3SectionId];
                const nextRows = [...(existing?.rows ?? []), newRow];
                return {
                  ...nr,
                  nested: {
                    ...(nr.nested ?? {}),
                    [level3SectionId]: { schema, rows: nextRows },
                  },
                };
              }),
            },
          },
        };
      }),
    );
    return newRow.id;
  }

  reorderLevel3Rows(
    mainRowId: string,
    level2SectionId: NestedSectionId,
    parentNestedRowId: string,
    level3SectionId: Level3SectionId,
    draggedId: string,
    targetId: string,
    place: 'before' | 'after',
  ): void {
    if (draggedId === targetId) return;
    this.mainRows.update((rows) =>
      rows.map((r) => {
        if (r.id !== mainRowId || !r.nested?.[level2SectionId]) return r;
        const section = r.nested[level2SectionId]!;
        return {
          ...r,
          nested: {
            ...r.nested,
            [level2SectionId]: {
              ...section,
              rows: section.rows.map((nr) => {
                if (nr.id !== parentNestedRowId) return nr;
                const l3 = nr.nested?.[level3SectionId];
                if (!l3) return nr;
                const list = [...l3.rows];
                const from = list.findIndex((x) => x.id === draggedId);
                if (from < 0) return nr;
                const [moved] = list.splice(from, 1);
                let insertAt = list.findIndex((x) => x.id === targetId);
                if (insertAt < 0) return nr;
                if (place === 'after') insertAt += 1;
                list.splice(insertAt, 0, moved);
                return {
                  ...nr,
                  nested: {
                    ...nr.nested,
                    [level3SectionId]: { ...l3, rows: list },
                  },
                };
              }),
            },
          },
        };
      }),
    );
  }

  private ensureLevel3NestedState(parentKey: string): void {
    this.level3NestedSectionOrder.update((ord) => {
      if (ord[parentKey]) return ord;
      const ids = LEVEL3_SECTION_TEMPLATES.map((s) => s.id);
      return { ...ord, [parentKey]: [...ids] };
    });
    this.level3NestedSectionPanelOpen.update((s) => ({
      ...s,
      [parentKey]: {
        followUpActions: s[parentKey]?.followUpActions ?? true,
        supportingNotes: s[parentKey]?.supportingNotes ?? false,
      },
    }));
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
