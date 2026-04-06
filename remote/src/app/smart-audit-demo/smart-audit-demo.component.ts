import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import type {
  MainGroupByColumnId,
  MainRowData,
  NestedSectionId,
  NestedSectionTemplate,
  OptionsPool,
  RowData,
} from './models/risk-table.models';
import { buildNestedSectionFloatInnerHtml } from './utils/nested-section-drag.util';
import { RiskTableDemoStore } from './state/risk-table-demo.store';
import { DynamicRiskTableComponent } from './components/dynamic-risk-table/dynamic-risk-table.component';
import { TableSectionPanelComponent } from './components/table-section-panel/table-section-panel.component';
import { SectionSearchComponent } from './atoms/section-search/section-search.component';
import { AddRowLinkComponent } from './atoms/add-row-link/add-row-link.component';
import { RiskRatingChartComponent } from './charts/risk-rating-chart/risk-rating-chart.component';
import { RiskHeatmapChartComponent } from './charts/risk-heatmap-chart/risk-heatmap-chart.component';
import { ResidualRiskMovementChartComponent } from './charts/residual-risk-movement-chart/residual-risk-movement-chart.component';

const MAIN_GROUP_BY_OPTIONS: { id: MainGroupByColumnId; label: string }[] = [
  { id: 'riskType', label: 'RISK TYPE' },
  { id: 'residual', label: 'RESIDUAL RISK RATING' },
  { id: 'inherent', label: 'INHERENT RISK RATING' },
];

const MAIN_GROUP_BY_CHIP: Record<MainGroupByColumnId, string> = {
  riskType: 'Risk Type',
  residual: 'Residual Risk Rating',
  inherent: 'Inherent Risk Rating',
};

/** Row shape for grouped main table blocks */
export interface MainGroupSectionView {
  key: string;
  label: string;
  tone: string;
  rows: MainRowData[];
}

@Component({
  selector: 'app-smart-audit-demo',
  standalone: true,
  imports: [
    DynamicRiskTableComponent,
    TableSectionPanelComponent,
    SectionSearchComponent,
    AddRowLinkComponent,
    RiskRatingChartComponent,
    RiskHeatmapChartComponent,
    ResidualRiskMovementChartComponent,
  ],
  templateUrl: './smart-audit-demo.component.html',
  styleUrl: './smart-audit-demo.component.scss',
  providers: [RiskTableDemoStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SmartAuditDemoComponent {
  readonly store = inject(RiskTableDemoStore);
  private readonly destroyRef = inject(DestroyRef);

  private pointerUnsub: (() => void) | null = null;
  private floatEl: HTMLDivElement | null = null;

  /** Sub-table panel being dragged (vertical reorder). */
  readonly nestedSectionDragging = signal<{
    mainRowId: string;
    sectionId: NestedSectionId;
  } | null>(null);

  readonly nestedSectionDropHover = signal<{
    mainRowId: string;
    targetSectionId: NestedSectionId;
    before: boolean;
  } | null>(null);

  readonly nestedPanelsTpl = viewChild<TemplateRef<{ $implicit: RowData }>>('nestedPanels');
  readonly groupByWrapRef = viewChild<ElementRef<HTMLElement>>('groupByWrap');

  readonly page = this.store.page;

  readonly mainGroupByOptions = MAIN_GROUP_BY_OPTIONS;

  readonly groupByMenuOpen = signal(false);
  /** Per group-key collapse; omitted key = expanded */
  readonly groupSectionOpen = signal<Record<string, boolean>>({});

  readonly mainGroupSections = computed((): MainGroupSectionView[] => {
    const col = this.store.mainGroupBy();
    if (!col) return [];
    const rows = this.store.filteredMainRows();
    const pool = this.store.optionsPool;
    const buckets = new Map<string, MainRowData[]>();
    for (const r of rows) {
      const raw = r.values[col];
      const key = typeof raw === 'string' && raw.length > 0 ? raw : '__empty__';
      const list = buckets.get(key) ?? [];
      list.push(r);
      buckets.set(key, list);
    }
    const out: MainGroupSectionView[] = [];
    for (const [key, groupRows] of buckets) {
      out.push({
        key,
        label: this.resolveGroupLabel(key, col, pool),
        tone: this.resolveGroupTone(key, col, pool),
        rows: groupRows,
      });
    }
    out.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
    return out;
  });

  readonly groupByChipText = computed(() => {
    const c = this.store.mainGroupBy();
    return c ? MAIN_GROUP_BY_CHIP[c] : '';
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelNestedSectionDrag());
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(ev: PointerEvent): void {
    if (!this.groupByMenuOpen()) return;
    const wrap = this.groupByWrapRef()?.nativeElement;
    if (wrap?.contains(ev.target as Node)) return;
    this.groupByMenuOpen.set(false);
  }

  readonly mainActiveEdit = computed(() => {
    const a = this.store.activeEdit();
    if (!a || a.scope !== 'main') return null;
    return { rowId: a.rowId, columnId: a.columnId };
  });

  nestedActiveEdit(mainRowId: string, sectionId: NestedSectionId): {
    rowId: string;
    columnId: string;
  } | null {
    const a = this.store.activeEdit();
    if (
      !a ||
      a.scope !== 'nested' ||
      a.mainRowId !== mainRowId ||
      a.sectionId !== sectionId
    ) {
      return null;
    }
    return { rowId: a.rowId, columnId: a.columnId };
  }

  schemaForRow(mainRow: RowData, sectionId: NestedSectionId) {
    const m = mainRow as MainRowData;
    return m.nested?.[sectionId]?.schema ?? this.sectionTemplate(sectionId).schema;
  }

  private sectionTemplate(sectionId: NestedSectionId) {
    return this.page().nestedSectionTemplates.find((s) => s.id === sectionId)!;
  }

  orderedNestedSections(mainRow: RowData): NestedSectionTemplate[] {
    const ids = this.store.nestedSectionOrderFor(mainRow.id);
    const templates = this.page().nestedSectionTemplates;
    return ids.map((id) => templates.find((t) => t.id === id)!);
  }

  visibleMainRowIds(): string[] {
    return this.store.filteredMainRows().map((r) => r.id);
  }

  toggleGroupByMenu(ev: Event): void {
    ev.stopPropagation();
    this.groupByMenuOpen.update((v) => !v);
  }

  selectMainGroupBy(column: MainGroupByColumnId): void {
    this.store.setMainGroupBy(column);
    this.groupByMenuOpen.set(false);
    this.groupSectionOpen.set({});
  }

  clearMainGroupBy(): void {
    this.store.setMainGroupBy(null);
    this.groupSectionOpen.set({});
  }

  isGroupSectionOpen(key: string): boolean {
    return this.groupSectionOpen()[key] !== false;
  }

  toggleGroupSection(key: string): void {
    const open = this.isGroupSectionOpen(key);
    this.groupSectionOpen.update((m) => ({ ...m, [key]: !open }));
  }

  isGroupAllSelected(rows: MainRowData[]): boolean {
    if (rows.length === 0) return false;
    const sel = this.store.mainSelectedIds();
    return rows.every((r) => !!sel[r.id]);
  }

  onGroupMainToggleSelectAll(rows: MainRowData[], selected: boolean): void {
    this.store.selectMainRowIds(
      rows.map((r) => r.id),
      selected,
    );
  }

  addMainRowInGroup(g: MainGroupSectionView): void {
    const col = this.store.mainGroupBy();
    const focus = { focusColumnId: 'name' as const };
    if (!col) {
      this.store.addMainRow(undefined, focus);
      return;
    }
    if (g.key === '__empty__') {
      this.store.addMainRow(undefined, focus);
    } else {
      this.store.addMainRow({ [col]: g.key }, focus);
    }
  }

  private resolveGroupLabel(key: string, col: MainGroupByColumnId, pool: OptionsPool): string {
    if (key === '__empty__') return 'Unassigned';
    const opts =
      col === 'riskType'
        ? pool.riskTypes
        : col === 'residual'
          ? pool.residualRatings
          : pool.inherentRatings;
    return opts.find((o) => o.value === key)?.label ?? key;
  }

  private resolveGroupTone(key: string, col: MainGroupByColumnId, pool: OptionsPool): string {
    if (key === '__empty__') return 'slate';
    if (col === 'riskType') {
      return pool.riskTypes.find((o) => o.value === key)?.tone ?? 'slate';
    }
    const ratingTone: Record<string, string> = {
      low: 'green',
      medium: 'amber',
      high: 'orange',
      critical: 'red',
    };
    return ratingTone[key] ?? 'slate';
  }

  onNestedSectionGripPointerDown(
    ev: PointerEvent,
    mainRow: RowData,
    section: NestedSectionTemplate,
  ): void {
    if (this.pointerUnsub) return;
    this.startNestedSectionPointerDrag(ev, mainRow, section);
  }

  private startNestedSectionPointerDrag(
    ev: PointerEvent,
    mainRow: RowData,
    section: NestedSectionTemplate,
  ): void {
    const float = document.createElement('div');
    this.floatEl = float;
    float.className = `nested-section-drag-float accent-${section.accent}`;
    float.innerHTML = buildNestedSectionFloatInnerHtml(section);
    document.body.appendChild(float);
    float.style.position = 'fixed';
    float.style.left = '0';
    float.style.top = '0';
    float.style.zIndex = '100001';
    float.style.pointerEvents = 'none';
    float.style.willChange = 'transform';

    const w = Math.min(560, window.innerWidth - 48);
    float.style.width = `${w}px`;

    const offX = 40;
    const offY = 18;
    const moveFloat = (clientX: number, clientY: number): void => {
      float.style.transform = `translate(${clientX - offX}px, ${clientY - offY}px) rotate(2deg)`;
    };
    moveFloat(ev.clientX, ev.clientY);

    this.nestedSectionDragging.set({ mainRowId: mainRow.id, sectionId: section.id });
    this.nestedSectionDropHover.set(null);
    document.body.style.userSelect = 'none';

    const findSectionTarget = (start: Element | null): HTMLElement | null => {
      let el: Element | null = start;
      while (el) {
        if (
          el instanceof HTMLElement &&
          el.hasAttribute('data-nested-section-id') &&
          el.hasAttribute('data-nested-main-row-id')
        ) {
          return el;
        }
        el = el.parentElement;
      }
      return null;
    };

    const onMove = (e: PointerEvent): void => {
      moveFloat(e.clientX, e.clientY);
      const els = document.elementsFromPoint(e.clientX, e.clientY);
      let hit: HTMLElement | null = null;
      for (const el of els) {
        hit = findSectionTarget(el);
        if (hit) break;
      }
      if (!hit) {
        this.nestedSectionDropHover.set(null);
        return;
      }
      const mid = hit.getAttribute('data-nested-main-row-id')!;
      const sid = hit.getAttribute('data-nested-section-id')! as NestedSectionId;
      if (mid !== mainRow.id) {
        this.nestedSectionDropHover.set(null);
        return;
      }
      if (sid === section.id) {
        this.nestedSectionDropHover.set(null);
        return;
      }
      const order = this.store.nestedSectionOrderFor(mainRow.id);
      if (!order.includes(sid)) {
        this.nestedSectionDropHover.set(null);
        return;
      }
      const r = hit.getBoundingClientRect();
      const before = e.clientY < r.top + r.height / 2;
      this.nestedSectionDropHover.set({
        mainRowId: mainRow.id,
        targetSectionId: sid,
        before,
      });
    };

    let finished = false;
    const onUp = (): void => {
      if (finished) return;
      finished = true;
      const drop = this.nestedSectionDropHover();
      this.cancelNestedSectionDrag();
      if (drop && drop.targetSectionId !== section.id) {
        this.store.reorderNestedSections(
          mainRow.id,
          section.id,
          drop.targetSectionId,
          drop.before ? 'before' : 'after',
        );
      }
    };

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);

    this.pointerUnsub = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
    };
  }

  private cancelNestedSectionDrag(): void {
    this.pointerUnsub?.();
    this.pointerUnsub = null;
    this.floatEl?.remove();
    this.floatEl = null;
    this.nestedSectionDragging.set(null);
    this.nestedSectionDropHover.set(null);
    document.body.style.userSelect = '';
  }

  onMainToggleSelectAll(selected: boolean): void {
    this.store.selectAllVisibleMain(selected);
  }

  onMainToggleRowSelect(ev: { rowId: string; selected: boolean }): void {
    this.store.toggleSelectMainRow(ev.rowId, ev.selected);
  }

  onMainToggleExpand(rowId: string): void {
    this.store.toggleExpandMainRow(rowId);
  }

  onMainCellActivate(ev: { rowId: string; columnId: string }): void {
    this.store.setActiveEdit({
      scope: 'main',
      mainRowId: ev.rowId,
      rowId: ev.rowId,
      columnId: ev.columnId,
    });
  }

  onMainCellValueChange(ev: { rowId: string; columnId: string; value: unknown }): void {
    this.store.updateMainCell(ev.rowId, ev.columnId, ev.value);
  }

  onMainCellCommit(ev: { rowId: string; columnId: string; value: unknown }): void {
    this.store.updateMainCell(ev.rowId, ev.columnId, ev.value);
    this.store.setActiveEdit(null);
  }

  onMainQuickAdd(ev: { rowId: string; sectionId: NestedSectionId }): void {
    this.store.expandMainRow(ev.rowId);
    this.store.setNestedSectionPanelOpen(ev.rowId, ev.sectionId, true);
    const newId = this.store.addNestedRow(ev.rowId, ev.sectionId);
    if (newId && ev.sectionId === 'subRisks') {
      this.store.setActiveEdit({
        scope: 'nested',
        mainRowId: ev.rowId,
        sectionId: ev.sectionId,
        rowId: newId,
        columnId: 'name',
      });
    }
  }

  onNestedCellActivate(
    mainRowId: string,
    sectionId: NestedSectionId,
    ev: { rowId: string; columnId: string },
  ): void {
    this.store.setActiveEdit({
      scope: 'nested',
      mainRowId,
      rowId: ev.rowId,
      columnId: ev.columnId,
      sectionId,
    });
  }

  onNestedCellValueChange(
    mainRowId: string,
    sectionId: NestedSectionId,
    ev: { rowId: string; columnId: string; value: unknown },
  ): void {
    this.store.updateNestedCell(mainRowId, sectionId, ev.rowId, ev.columnId, ev.value);
  }

  onNestedCellCommit(
    mainRowId: string,
    sectionId: NestedSectionId,
    ev: { rowId: string; columnId: string; value: unknown },
  ): void {
    this.store.updateNestedCell(mainRowId, sectionId, ev.rowId, ev.columnId, ev.value);
    this.store.setActiveEdit(null);
  }

  onNestedAddRow(mainRowId: string, sectionId: NestedSectionId): void {
    const newId = this.store.addNestedRow(mainRowId, sectionId);
    if (!newId) return;
    this.store.setActiveEdit({
      scope: 'nested',
      mainRowId,
      sectionId,
      rowId: newId,
      columnId: 'name',
    });
  }

  onNestedToggleSelectAll(
    mainRowId: string,
    sectionId: NestedSectionId,
    selected: boolean,
  ): void {
    const ids = this.store.filteredNestedRows(mainRowId, sectionId).map((r) => r.id);
    this.store.selectAllNestedVisible(mainRowId, sectionId, ids, selected);
  }

  onNestedToggleRowSelect(
    mainRowId: string,
    sectionId: NestedSectionId,
    ev: { rowId: string; selected: boolean },
  ): void {
    this.store.toggleSelectNested(mainRowId, sectionId, ev.rowId, ev.selected);
  }

  toolbarCreate(): void {
    console.info('Create (demo)');
  }
}
