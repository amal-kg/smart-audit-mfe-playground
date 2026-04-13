import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
} from '@angular/core';
import { NgStyle } from '@angular/common';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { SectionSearchComponent } from '../../atoms/section-search/section-search.component';
import { CellTextInlineEditorComponent } from '../../atoms/cell-text-inline-editor/cell-text-inline-editor.component';
import { CellLabelPillComponent } from '../../atoms/cell-label-pill/cell-label-pill.component';
import { CellStatusPillComponent } from '../../atoms/cell-status-pill/cell-status-pill.component';
import { CellSelectEditorComponent } from '../../atoms/cell-select-editor/cell-select-editor.component';
import { CellDateEditorComponent } from '../../atoms/cell-date-editor/cell-date-editor.component';
import { CellUserPickerComponent } from '../../atoms/cell-user-picker/cell-user-picker.component';
import { TryoutRiskChipComponent } from './atoms/tryout-risk-chip.component';
import { TryoutOwnerPillComponent } from './atoms/tryout-owner-pill.component';
import type { OptionItem, UserOption } from '../../models/risk-table.models';

type RiskTone = 'operational' | 'financial' | 'compliance';
type RatingTone = 'low' | 'medium' | 'high' | 'critical';
type SectionId = 'subRisks' | 'controls' | 'mitigationPlans' | 'causes';

interface RiskRow {
  id: string;
  name: string;
  type: RiskTone;
  residual: RatingTone;
  inherent: RatingTone;
  department: string;
  owner: string;
  dueDate: string;
}

interface FlatNodeBase {
  key: string;
  level: 1 | 2 | 3;
}

interface MainNode extends FlatNodeBase {
  kind: 'main';
  level: 1;
  row: RiskRow;
  /** Index in `mainOrder` (for drag-reorder). */
  mainPos: number;
}

interface SectionNode extends FlatNodeBase {
  kind: 'section';
  level: 2 | 3;
  sectionId: SectionId;
  parentMainId: string;
  parentRowId?: string;
  title: string;
  count: number;
}

interface DataNode extends FlatNodeBase {
  kind: 'data';
  level: 2 | 3;
  row: RiskRow;
  parentMainId: string;
  parentSectionId: SectionId;
  /** Drag index within L2 list for this section (when level 2). */
  l2Pos?: number;
  l2SecKey?: string;
  /** Drag index within L3 list (when level 3). */
  l3Pos?: number;
  l3SecKey?: string;
}

type FlatNode = MainNode | SectionNode | DataNode;

const SECTION_META: { id: SectionId; title: string }[] = [
  { id: 'subRisks', title: 'Sub Risks' },
  { id: 'controls', title: 'Controls' },
  { id: 'mitigationPlans', title: 'Mitigation Plan' },
  { id: 'causes', title: 'Cause' },
];

const RISK_TYPES: RiskTone[] = ['operational', 'financial', 'compliance'];
const RATING_TYPES: RatingTone[] = ['low', 'medium', 'high', 'critical'];
const OWNER_NAMES = [
  'Daniel Kim',
  'Cameron Hall',
  'Jerome White',
  'Marvin Lee',
  'Jennifer Gray',
  'Brooke Hart',
  'Albert Ross',
  'Jane Cooper',
  'Floyd Miles',
  'Robert Fox',
];
const DEPARTMENTS = ['Finance', 'Human Resource', 'IT Security', 'Operations', 'Compliance'];

const COL_KEYS = [
  'drag',
  'tree',
  'id',
  'name',
  'type',
  'res',
  'inh',
  'dept',
  'owner',
  'date',
] as const;
type ColKey = (typeof COL_KEYS)[number];

/** Editable data columns (one active editor at a time). */
type TryoutEditableColId =
  | 'id'
  | 'name'
  | 'type'
  | 'residual'
  | 'inherent'
  | 'department'
  | 'owner'
  | 'dueDate';

const TRYOUT_RISK_TYPE_OPTIONS: OptionItem[] = [
  { value: 'operational', label: 'Operational', tone: 'blue' },
  { value: 'financial', label: 'Financial', tone: 'purple' },
  { value: 'compliance', label: 'Compliance', tone: 'pink' },
];

const TRYOUT_RATING_OPTIONS: OptionItem[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

@Component({
  selector: 'app-risk-table-tryout',
  standalone: true,
  imports: [
    ScrollingModule,
    NgStyle,
    SectionSearchComponent,
    CellTextInlineEditorComponent,
    CellLabelPillComponent,
    CellStatusPillComponent,
    CellSelectEditorComponent,
    CellDateEditorComponent,
    CellUserPickerComponent,
    TryoutRiskChipComponent,
    TryoutOwnerPillComponent,
  ],
  templateUrl: './risk-table-tryout.component.html',
  styleUrl: './risk-table-tryout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskTableTryoutComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly viewportRowPx = 38;

  readonly mainRowCount = signal(3000);
  readonly level2RowsPerSection = signal(40);
  readonly level3RowsPerExpandedLevel2 = signal(8);

  readonly mainSearch = signal('');
  readonly sectionSearch = signal<Record<string, string>>({});
  readonly level3Search = signal<Record<string, string>>({});

  /** Permutation: position -> main row index `i`. */
  readonly mainOrder = signal<number[]>([]);
  readonly l2Orders = signal<Record<string, number[]>>({});
  readonly l3Orders = signal<Record<string, number[]>>({});

  readonly colWidths = signal<Record<ColKey, number>>({
    drag: 32,
    tree: 44,
    id: 130,
    name: 280,
    type: 140,
    res: 140,
    inh: 140,
    dept: 170,
    owner: 170,
    date: 120,
  });

  readonly expandedMain = signal<Record<string, boolean>>({});
  readonly expandedSection = signal<Record<string, boolean>>({});
  readonly expandedLevel2Row = signal<Record<string, boolean>>({});
  readonly expandedLevel3Section = signal<Record<string, boolean>>({});

  /** User edits keyed by stable `FlatNode.key`. */
  readonly rowOverrides = signal<Record<string, Partial<RiskRow>>>({});

  readonly activeCell = signal<{ nodeKey: string; columnId: TryoutEditableColId } | null>(null);

  readonly tryoutRiskTypeOptions = TRYOUT_RISK_TYPE_OPTIONS;
  readonly tryoutRatingOptions = TRYOUT_RATING_OPTIONS;
  readonly tryoutDepartmentOptions: OptionItem[] = DEPARTMENTS.map((d) => ({
    value: d,
    label: d,
  }));
  readonly tryoutOwnerUsers: UserOption[] = OWNER_NAMES.map((name) => ({ id: name, name }));

  private resizeCleanup: (() => void) | null = null;

  readonly gridTemplateColumns = computed(() => {
    const w = this.colWidths();
    return `${w.drag}px ${w.tree}px ${w.id}px minmax(${w.name}px, 1.4fr) ${w.type}px ${w.res}px ${w.inh}px ${w.dept}px ${w.owner}px ${w.date}px`;
  });

  readonly mainTotal = computed(() => Math.max(0, this.mainRowCount()));

  readonly mainFilteredTotal = computed(() => {
    void this.rowOverrides();
    const n = this.mainTotal();
    const q = this.mainSearch().trim().toLowerCase();
    if (!q) return n;
    let c = 0;
    for (let i = 0; i < n; i += 1) {
      const base = this.buildMainRow(i);
      const mainKey = `main:${base.id}`;
      const merged = this.mergeRow(base, mainKey);
      if (this.rowMatches(merged, q)) c += 1;
    }
    return c;
  });

  readonly nodes = computed<FlatNode[]>(() => {
    void this.rowOverrides();

    const out: FlatNode[] = [];
    const mainCount = this.mainTotal();
    const l2Count = Math.max(0, this.level2RowsPerSection());
    const l3Count = Math.max(0, this.level3RowsPerExpandedLevel2());
    const openMain = this.expandedMain();
    const openSection = this.expandedSection();
    const openL2 = this.expandedLevel2Row();
    const openL3Sec = this.expandedLevel3Section();

    const qMain = this.mainSearch().trim().toLowerCase();
    const order = this.mainOrderSnapshot(mainCount);

    for (let mainPos = 0; mainPos < order.length; mainPos += 1) {
      const mi = order[mainPos]!;
      const main = this.buildMainRow(mi);
      const mainKey = `main:${main.id}`;
      const mainRow = this.mergeRow(main, mainKey);
      if (qMain && !this.rowMatches(mainRow, qMain)) continue;

      out.push({
        kind: 'main',
        key: mainKey,
        level: 1,
        row: mainRow,
        mainPos,
      });

      if (!openMain[main.id]) continue;

      for (const section of SECTION_META) {
        const secKey = this.sectionKey(main.id, section.id);
        const qSec = (this.sectionSearch()[secKey] ?? '').trim().toLowerCase();
        const jOrder = this.l2OrderSnapshot(secKey, l2Count);

        const js = jOrder.filter((j) => {
          if (!qSec) return true;
          const l2Base = this.buildChildRow(main.id, section.id, j, 2);
          const l2K = `l2:${main.id}:${section.id}:${l2Base.id}`;
          const l2 = this.mergeRow(l2Base, l2K);
          return this.rowMatches(l2, qSec);
        });

        out.push({
          kind: 'section',
          key: `sec:${secKey}`,
          level: 2,
          sectionId: section.id,
          parentMainId: main.id,
          title: section.title,
          count: qSec ? js.length : l2Count,
        });

        if (!openSection[secKey]) continue;

        let l2Pos = 0;
        for (const j of jOrder) {
          const l2Base = this.buildChildRow(main.id, section.id, j, 2);
          const l2NodeKey = `l2:${main.id}:${section.id}:${l2Base.id}`;
          const l2 = this.mergeRow(l2Base, l2NodeKey);
          if (qSec && !this.rowMatches(l2, qSec)) continue;

          out.push({
            kind: 'data',
            key: l2NodeKey,
            level: 2,
            row: l2,
            parentMainId: main.id,
            parentSectionId: section.id,
            l2Pos,
            l2SecKey: secKey,
          });
          l2Pos += 1;

          const l2Key = this.level2RowKey(main.id, section.id, l2Base.id);
          if (!openL2[l2Key]) continue;

          const l3SecKey = this.level3SectionKey(main.id, section.id, l2.id);
          const qL3 = (this.level3Search()[l3SecKey] ?? '').trim().toLowerCase();
          const kOrder = this.l3OrderSnapshot(l3SecKey, l3Count);
          const ks = kOrder.filter((k) => {
            if (!qL3) return true;
            const l3Base = this.buildGrandChildRow(main.id, section.id, j, k);
            const l3K = `l3:${main.id}:${section.id}:${j}:${l3Base.id}`;
            const l3 = this.mergeRow(l3Base, l3K);
            return this.rowMatches(l3, qL3);
          });

          out.push({
            kind: 'section',
            key: `sec3:${l3SecKey}`,
            level: 3,
            sectionId: section.id,
            parentMainId: main.id,
            parentRowId: l2.id,
            title: `${section.title} Details`,
            count: qL3 ? ks.length : l3Count,
          });

          if (!openL3Sec[l3SecKey]) continue;

          let l3Pos = 0;
          for (const k of kOrder) {
            const l3Base = this.buildGrandChildRow(main.id, section.id, j, k);
            const l3NodeKey = `l3:${main.id}:${section.id}:${j}:${l3Base.id}`;
            const l3 = this.mergeRow(l3Base, l3NodeKey);
            if (qL3 && !this.rowMatches(l3, qL3)) continue;
            out.push({
              kind: 'data',
              key: l3NodeKey,
              level: 3,
              row: l3,
              parentMainId: main.id,
              parentSectionId: section.id,
              l3Pos,
              l3SecKey,
            });
            l3Pos += 1;
          }
        }
      }
    }
    return out;
  });

  readonly visibleCount = computed(() => this.nodes().length);

  trackByNode = (_: number, n: FlatNode): string => n.key;

  constructor() {
    effect(() => {
      const n = this.mainRowCount();
      this.mainOrder.set(Array.from({ length: n }, (_, i) => i));
    });

    effect(() => {
      this.level2RowsPerSection();
      this.l2Orders.set({});
    });

    effect(() => {
      this.level3RowsPerExpandedLevel2();
      this.l3Orders.set({});
    });

    this.destroyRef.onDestroy(() => this.resizeCleanup?.());
  }

  setMainSearch(v: string): void {
    this.mainSearch.set(v);
  }

  setSectionSearch(secKey: string, v: string): void {
    this.sectionSearch.update((m) => ({ ...m, [secKey]: v }));
  }

  setLevel3Search(l3SecKey: string, v: string): void {
    this.level3Search.update((m) => ({ ...m, [l3SecKey]: v }));
  }

  isActiveCell(nodeKey: string, columnId: TryoutEditableColId): boolean {
    const a = this.activeCell();
    return a !== null && a.nodeKey === nodeKey && a.columnId === columnId;
  }

  private mergeRow(base: RiskRow, nodeKey: string): RiskRow {
    const o = this.rowOverrides()[nodeKey];
    if (!o || !Object.keys(o).length) return base;
    return { ...base, ...o };
  }

  patchRow(nodeKey: string, patch: Partial<RiskRow>): void {
    this.rowOverrides.update((m) => {
      const next = { ...m[nodeKey], ...patch } as Partial<RiskRow>;
      if (next.type !== undefined && !RISK_TYPES.includes(next.type as RiskTone)) {
        delete next.type;
      }
      if (next.residual !== undefined && !RATING_TYPES.includes(next.residual as RatingTone)) {
        delete next.residual;
      }
      if (next.inherent !== undefined && !RATING_TYPES.includes(next.inherent as RatingTone)) {
        delete next.inherent;
      }
      return { ...m, [nodeKey]: next };
    });
  }

  typeLabel(type: RiskTone): string {
    return TRYOUT_RISK_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
  }

  ratingLabel(rating: RatingTone): string {
    return TRYOUT_RATING_OPTIONS.find((o) => o.value === rating)?.label ?? rating;
  }

  onTryoutCellClick(ev: MouseEvent, nodeKey: string, columnId: TryoutEditableColId): void {
    ev.stopPropagation();
    this.activeCell.set({ nodeKey, columnId });
  }

  onCellValueChange(nodeKey: string, patch: Partial<RiskRow>): void {
    this.patchRow(nodeKey, patch);
  }

  onCellCommit(nodeKey: string, patch: Partial<RiskRow>): void {
    this.patchRow(nodeKey, patch);
    this.activeCell.set(null);
  }

  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(ev: PointerEvent): void {
    const t = ev.target as Node | null;
    if (t && this.hostRef.nativeElement.contains(t)) return;
    queueMicrotask(() => {
      this.activeCell.set(null);
    });
  }

  updateMainCount(v: string): void {
    this.mainRowCount.set(this.sanitizeCount(v, 1, 15000));
  }

  updateLevel2Count(v: string): void {
    this.level2RowsPerSection.set(this.sanitizeCount(v, 0, 500));
  }

  updateLevel3Count(v: string): void {
    this.level3RowsPerExpandedLevel2.set(this.sanitizeCount(v, 0, 200));
  }

  toggleMain(rowId: string): void {
    this.expandedMain.update((m) => ({ ...m, [rowId]: !m[rowId] }));
  }

  toggleSection(mainRowId: string, sectionId: SectionId): void {
    const key = this.sectionKey(mainRowId, sectionId);
    this.expandedSection.update((m) => ({ ...m, [key]: !m[key] }));
  }

  toggleLevel2(mainRowId: string, sectionId: SectionId, rowId: string): void {
    const key = this.level2RowKey(mainRowId, sectionId, rowId);
    this.expandedLevel2Row.update((m) => ({ ...m, [key]: !m[key] }));
  }

  toggleLevel3Section(mainRowId: string, sectionId: SectionId, level2RowId: string): void {
    const key = this.level3SectionKey(mainRowId, sectionId, level2RowId);
    this.expandedLevel3Section.update((m) => ({ ...m, [key]: !m[key] }));
  }

  isMainExpanded(rowId: string): boolean {
    return !!this.expandedMain()[rowId];
  }

  isSectionExpanded(mainRowId: string, sectionId: SectionId): boolean {
    return !!this.expandedSection()[this.sectionKey(mainRowId, sectionId)];
  }

  isLevel2Expanded(mainRowId: string, sectionId: SectionId, rowId: string): boolean {
    return !!this.expandedLevel2Row()[this.level2RowKey(mainRowId, sectionId, rowId)];
  }

  isLevel3SectionExpanded(mainRowId: string, sectionId: SectionId, level2RowId: string): boolean {
    return !!this.expandedLevel3Section()[this.level3SectionKey(mainRowId, sectionId, level2RowId)];
  }

  /** Column resize (classic-style drag on header edge). */
  startResize(ev: MouseEvent, col: ColKey): void {
    ev.preventDefault();
    ev.stopPropagation();
    const startX = ev.clientX;
    const startW = this.colWidths()[col];
    const minW = col === 'name' ? 120 : 48;
    const maxW = col === 'name' ? 560 : 420;

    const onMove = (e: MouseEvent): void => {
      const delta = e.clientX - startX;
      const next = Math.round(Math.max(minW, Math.min(maxW, startW + delta)));
      this.colWidths.update((m) => ({ ...m, [col]: next }));
    };

    const onUp = (): void => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      this.resizeCleanup = null;
    };

    this.resizeCleanup = onUp;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  /** Reorder main rows (disabled while main search is active). */
  onMainGripDown(ev: MouseEvent, fromPos: number): void {
    if (this.mainSearch().trim()) return;
    ev.preventDefault();
    const onUp = (e: MouseEvent): void => {
      document.removeEventListener('mouseup', onUp);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest('[data-tryout-main-pos]');
      const to = row?.getAttribute('data-tryout-main-pos');
      if (to == null) return;
      const toPos = Number.parseInt(to, 10);
      if (Number.isNaN(toPos) || toPos === fromPos) return;
      this.swapMainOrder(fromPos, toPos);
    };
    document.addEventListener('mouseup', onUp);
  }

  onL2GripDown(ev: MouseEvent, secKey: string, fromPos: number, l2Count: number): void {
    const q = (this.sectionSearch()[secKey] ?? '').trim();
    if (q) return;
    ev.preventDefault();
    const onUp = (e: MouseEvent): void => {
      document.removeEventListener('mouseup', onUp);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest('[data-tryout-l2-pos]');
      const sk = row?.getAttribute('data-tryout-l2-sec');
      const to = row?.getAttribute('data-tryout-l2-pos');
      if (sk !== secKey || to == null) return;
      const toPos = Number.parseInt(to, 10);
      if (Number.isNaN(toPos) || toPos === fromPos) return;
      this.swapL2Order(secKey, l2Count, fromPos, toPos);
    };
    document.addEventListener('mouseup', onUp);
  }

  onL3GripDown(ev: MouseEvent, l3SecKey: string, fromPos: number, l3Count: number): void {
    const q = (this.level3Search()[l3SecKey] ?? '').trim();
    if (q) return;
    ev.preventDefault();
    const onUp = (e: MouseEvent): void => {
      document.removeEventListener('mouseup', onUp);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest('[data-tryout-l3-pos]');
      const lk = row?.getAttribute('data-tryout-l3-sec');
      const to = row?.getAttribute('data-tryout-l3-pos');
      if (lk !== l3SecKey || to == null) return;
      const toPos = Number.parseInt(to, 10);
      if (Number.isNaN(toPos) || toPos === fromPos) return;
      this.swapL3Order(l3SecKey, l3Count, fromPos, toPos);
    };
    document.addEventListener('mouseup', onUp);
  }

  private swapMainOrder(a: number, b: number): void {
    const n = this.mainTotal();
    const o = [...this.mainOrderSnapshot(n)];
    const t = o[a];
    o[a] = o[b]!;
    o[b] = t!;
    this.mainOrder.set(o);
  }

  private swapL2Order(secKey: string, l2Count: number, a: number, b: number): void {
    const o = [...this.l2OrderSnapshot(secKey, l2Count)];
    const t = o[a];
    o[a] = o[b]!;
    o[b] = t!;
    this.l2Orders.update((m) => ({ ...m, [secKey]: o }));
  }

  private swapL3Order(l3SecKey: string, l3Count: number, a: number, b: number): void {
    const o = [...this.l3OrderSnapshot(l3SecKey, l3Count)];
    const t = o[a];
    o[a] = o[b]!;
    o[b] = t!;
    this.l3Orders.update((m) => ({ ...m, [l3SecKey]: o }));
  }

  private mainOrderSnapshot(n: number): number[] {
    const cur = this.mainOrder();
    if (cur.length === n) return cur;
    return Array.from({ length: n }, (_, i) => i);
  }

  private l2OrderSnapshot(secKey: string, l2Count: number): number[] {
    const cur = this.l2Orders()[secKey];
    if (cur && cur.length === l2Count) return cur;
    return Array.from({ length: l2Count }, (_, j) => j);
  }

  private l3OrderSnapshot(l3SecKey: string, l3Count: number): number[] {
    const cur = this.l3Orders()[l3SecKey];
    if (cur && cur.length === l3Count) return cur;
    return Array.from({ length: l3Count }, (_, k) => k);
  }

  private rowMatches(r: RiskRow, q: string): boolean {
    if (!q) return true;
    const t = [
      r.id,
      r.name,
      r.type,
      r.residual,
      r.inherent,
      r.department,
      r.owner,
      r.dueDate,
    ]
      .join(' ')
      .toLowerCase();
    return t.includes(q);
  }

  private sanitizeCount(raw: string, min: number, max: number): number {
    const n = Number.parseInt(raw, 10);
    if (Number.isNaN(n)) return min;
    return Math.max(min, Math.min(max, n));
  }

  sectionKey(mainId: string, sectionId: SectionId): string {
    return `${mainId}|${sectionId}`;
  }

  private level2RowKey(mainId: string, sectionId: SectionId, rowId: string): string {
    return `${mainId}|${sectionId}|${rowId}`;
  }

  level3SectionKey(mainId: string, sectionId: SectionId, level2RowId: string): string {
    return `${mainId}|${sectionId}|${level2RowId}|l3sec`;
  }

  private buildMainRow(index: number): RiskRow {
    const id = `RK-${3700 + index}`;
    const type = RISK_TYPES[index % RISK_TYPES.length];
    const residual = RATING_TYPES[(index * 3 + 1) % RATING_TYPES.length];
    const inherent = RATING_TYPES[(index * 5 + 2) % RATING_TYPES.length];
    const dueDate = this.makeDate(index);
    return {
      id,
      name: `Generated Risk ${130 + index}`,
      type,
      residual,
      inherent,
      department: DEPARTMENTS[index % DEPARTMENTS.length] ?? 'Finance',
      owner: OWNER_NAMES[index % OWNER_NAMES.length] ?? 'Daniel Kim',
      dueDate,
    };
  }

  private buildChildRow(
    mainRowId: string,
    sectionId: SectionId,
    childIndex: number,
    depth: 2 | 3,
  ): RiskRow {
    const seed = this.hash(`${mainRowId}:${sectionId}:${childIndex}:${depth}`);
    const type = RISK_TYPES[seed % RISK_TYPES.length] ?? 'operational';
    const residual = RATING_TYPES[(seed + 1) % RATING_TYPES.length] ?? 'low';
    const inherent = RATING_TYPES[(seed + 2) % RATING_TYPES.length] ?? 'low';
    return {
      id: `${mainRowId}-${sectionId}-${childIndex + 1}`,
      name: `${this.prettySection(sectionId)} item ${childIndex + 1}`,
      type,
      residual,
      inherent,
      department: DEPARTMENTS[(seed + 3) % DEPARTMENTS.length] ?? 'Finance',
      owner: OWNER_NAMES[(seed + 4) % OWNER_NAMES.length] ?? 'Daniel Kim',
      dueDate: this.makeDate(seed + childIndex),
    };
  }

  private buildGrandChildRow(
    mainRowId: string,
    sectionId: SectionId,
    level2Index: number,
    level3Index: number,
  ): RiskRow {
    const seed = this.hash(`${mainRowId}:${sectionId}:${level2Index}:${level3Index}:l3`);
    const type = RISK_TYPES[(seed + 1) % RISK_TYPES.length] ?? 'financial';
    const residual = RATING_TYPES[(seed + 2) % RATING_TYPES.length] ?? 'low';
    const inherent = RATING_TYPES[(seed + 3) % RATING_TYPES.length] ?? 'medium';
    return {
      id: `${mainRowId}-${sectionId}-${level2Index + 1}-${level3Index + 1}`,
      name: `Detail ${level3Index + 1} for ${this.prettySection(sectionId)} ${level2Index + 1}`,
      type,
      residual,
      inherent,
      department: DEPARTMENTS[(seed + 5) % DEPARTMENTS.length] ?? 'Operations',
      owner: OWNER_NAMES[(seed + 6) % OWNER_NAMES.length] ?? 'Brooke Hart',
      dueDate: this.makeDate(seed + level3Index + 9),
    };
  }

  private prettySection(id: SectionId): string {
    const m = SECTION_META.find((s) => s.id === id);
    return m?.title ?? id;
  }

  private makeDate(seed: number): string {
    const month = ((seed % 12) + 1).toString().padStart(2, '0');
    const day = (((seed * 7) % 27) + 1).toString().padStart(2, '0');
    return `2026-${month}-${day}`;
  }

  private hash(input: string): number {
    let h = 0;
    for (let i = 0; i < input.length; i += 1) {
      h = (h << 5) - h + input.charCodeAt(i);
      h |= 0;
    }
    return Math.abs(h);
  }
}
