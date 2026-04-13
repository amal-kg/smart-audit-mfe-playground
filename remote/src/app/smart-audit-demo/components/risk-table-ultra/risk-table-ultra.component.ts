import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  HostListener,
  inject,
  signal,
  ElementRef,
  viewChild,
  AfterViewInit,
} from '@angular/core';
import { NgStyle } from '@angular/common';
import { SectionSearchComponent } from '../../atoms/section-search/section-search.component';
import { CellTextInlineEditorComponent } from '../../atoms/cell-text-inline-editor/cell-text-inline-editor.component';
import { CellLabelPillComponent } from '../../atoms/cell-label-pill/cell-label-pill.component';
import { CellStatusPillComponent } from '../../atoms/cell-status-pill/cell-status-pill.component';
import { CellSelectEditorComponent } from '../../atoms/cell-select-editor/cell-select-editor.component';
import { CellDateEditorComponent } from '../../atoms/cell-date-editor/cell-date-editor.component';
import { CellUserPickerComponent } from '../../atoms/cell-user-picker/cell-user-picker.component';
import { TryoutRiskChipComponent } from '../risk-table-tryout/atoms/tryout-risk-chip.component';
import { TryoutOwnerPillComponent } from '../risk-table-tryout/atoms/tryout-owner-pill.component';
import { CellQuillPopoverComponent } from '../../atoms/cell-quill-popover/cell-quill-popover.component';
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
  status: string;
  priority: string;
  likelihood: RatingTone;
  impact: RatingTone;
  strategy: string;
  reviewDate: string;
  reviewer: string;
  source: string;
  notes: string;
  /** Rich HTML from Quill (stored as string). */
  description: string;
  referenceId: string;
}

interface FlatNodeBase {
  key: string;
  level: 1 | 2 | 3;
}

interface MainNode extends FlatNodeBase {
  kind: 'main';
  level: 1;
  row: RiskRow;
  /** Original id from data generator (expansion / drag keys stay stable if display id is edited). */
  canonicalRowId: string;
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
  /** Original id from generator (toggles / keys stay stable if display id is edited). */
  canonicalRowId: string;
  parentMainId: string;
  parentSectionId: SectionId;
  l2Pos?: number;
  l2SecKey?: string;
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
  'stat',
  'pri',
  'lkh',
  'imp',
  'strat',
  'revDt',
  'revwr',
  'src',
  'notes',
  'desc',
  'ref',
] as const;
type ColKey = (typeof COL_KEYS)[number];

/** Editable data columns (classic-style: one active cell at a time). */
export type UltraEditableColId =
  | 'id'
  | 'name'
  | 'type'
  | 'residual'
  | 'inherent'
  | 'department'
  | 'owner'
  | 'dueDate'
  | 'status'
  | 'priority'
  | 'likelihood'
  | 'impact'
  | 'strategy'
  | 'reviewDate'
  | 'reviewer'
  | 'source'
  | 'notes'
  | 'referenceId';

const ULTRA_RISK_TYPE_OPTIONS: OptionItem[] = [
  { value: 'operational', label: 'Operational', tone: 'blue' },
  { value: 'financial', label: 'Financial', tone: 'purple' },
  { value: 'compliance', label: 'Compliance', tone: 'pink' },
];

const ULTRA_RATING_OPTIONS: OptionItem[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const ULTRA_STATUS_OPTIONS: OptionItem[] = [
  { value: 'Defined', label: 'Defined' },
  { value: 'Open', label: 'Open' },
  { value: 'Mitigated', label: 'Mitigated' },
  { value: 'Accepted', label: 'Accepted' },
  { value: 'Draft', label: 'Draft' },
];

const ULTRA_PRIORITY_OPTIONS: OptionItem[] = [
  { value: 'P1', label: 'P1' },
  { value: 'P2', label: 'P2' },
  { value: 'P3', label: 'P3' },
  { value: 'P4', label: 'P4' },
];

const STRATEGY_PRESETS = ['Reduce', 'Accept', 'Transfer', 'Avoid'] as const;
const SOURCE_PRESETS = ['Internal', 'External', 'Audit', 'Incident'] as const;

export interface VirtualNode {
  node: FlatNode;
  top: number;
  index: number;
}

@Component({
  selector: 'app-risk-table-ultra',
  standalone: true,
  imports: [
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
    CellQuillPopoverComponent,
  ],
  templateUrl: './risk-table-ultra.component.html',
  styleUrl: './risk-table-ultra.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskTableUltraComponent implements AfterViewInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly viewportRowPx = 38;
  readonly overscanCount = 100; // Aggressive overscan to prevent white flashes!

  readonly viewportRef = viewChild<ElementRef<HTMLElement>>('ultraViewport');

  readonly scrollTop = signal(0);
  readonly viewportHeight = signal(740);

  readonly mainRowCount = signal(10000);
  readonly level2RowsPerSection = signal(40);
  readonly level3RowsPerExpandedLevel2 = signal(8);

  readonly mainSearch = signal('');
  readonly sectionSearch = signal<Record<string, string>>({});
  readonly level3Search = signal<Record<string, string>>({});

  readonly mainOrder = signal<number[]>([]);
  readonly l2Orders = signal<Record<string, number[]>>({});
  readonly l3Orders = signal<Record<string, number[]>>({});

  readonly colWidths = signal<Record<ColKey, number>>({
    drag: 32,
    tree: 44,
    id: 130,
    name: 260,
    type: 130,
    res: 120,
    inh: 120,
    dept: 150,
    owner: 150,
    date: 110,
    stat: 120,
    pri: 72,
    lkh: 110,
    imp: 110,
    strat: 120,
    revDt: 110,
    revwr: 150,
    src: 110,
    notes: 200,
    desc: 220,
    ref: 110,
  });

  readonly expandedMain = signal<Record<string, boolean>>({});
  readonly expandedSection = signal<Record<string, boolean>>({});
  readonly expandedLevel2Row = signal<Record<string, boolean>>({});
  readonly expandedLevel3Section = signal<Record<string, boolean>>({});

  /** User edits keyed by stable `FlatNode.key` (not display id). */
  readonly rowOverrides = signal<Record<string, Partial<RiskRow>>>({});

  /** Classic-style: which cell is in edit mode (click to edit; blur / outside click closes). */
  readonly activeCell = signal<{ nodeKey: string; columnId: UltraEditableColId } | null>(null);

  readonly ultraRiskTypeOptions = ULTRA_RISK_TYPE_OPTIONS;
  readonly ultraRatingOptions = ULTRA_RATING_OPTIONS;
  readonly ultraStatusOptions = ULTRA_STATUS_OPTIONS;
  readonly ultraPriorityOptions = ULTRA_PRIORITY_OPTIONS;
  readonly ultraDepartmentOptions: OptionItem[] = DEPARTMENTS.map((d) => ({
    value: d,
    label: d,
  }));
  readonly ultraOwnerUsers: UserOption[] = OWNER_NAMES.map((name) => ({ id: name, name }));

  private resizeCleanup: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;

  /**
   * Pure pixel tracks only — no `fr`. Header and body are separate grids; `fr` resolves against
   * each container’s width, so mixed widths broke horizontal scroll alignment with the header.
   */
  readonly gridTemplateColumns = computed(() => {
    const w = this.colWidths();
    return [
      `${w.drag}px`,
      `${w.tree}px`,
      `${w.id}px`,
      `${w.name}px`,
      `${w.type}px`,
      `${w.res}px`,
      `${w.inh}px`,
      `${w.dept}px`,
      `${w.owner}px`,
      `${w.date}px`,
      `${w.stat}px`,
      `${w.pri}px`,
      `${w.lkh}px`,
      `${w.imp}px`,
      `${w.strat}px`,
      `${w.revDt}px`,
      `${w.revwr}px`,
      `${w.src}px`,
      `${w.notes}px`,
      `${w.desc}px`,
      `${w.ref}px`,
    ].join(' ');
  });

  /** Sum of column widths — virtual rows are `position:absolute` so this pins list min-width to the header grid. */
  readonly gridMinWidthPx = computed(() => {
    const w = this.colWidths();
    return (
      w.drag +
      w.tree +
      w.id +
      w.name +
      w.type +
      w.res +
      w.inh +
      w.dept +
      w.owner +
      w.date +
      w.stat +
      w.pri +
      w.lkh +
      w.imp +
      w.strat +
      w.revDt +
      w.revwr +
      w.src +
      w.notes +
      w.desc +
      w.ref
    );
  });

  readonly mainTotal = computed(() => Math.max(0, this.mainRowCount()));

  readonly mainFilteredTotal = computed(() => {
    const n = this.mainTotal();
    const q = this.mainSearch().trim().toLowerCase();
    if (!q) return n;
    let c = 0;
    for (let i = 0; i < n; i += 1) {
      const base = this.buildMainRow(i);
      const merged = this.mergeRow(base, `main:${base.id}`);
      if (this.rowMatches(merged, q)) c += 1;
    }
    return c;
  });

  readonly allNodes = computed<FlatNode[]>(() => {
    // Ensure this computed re-runs whenever any cell override changes (mergeRow only touches some keys).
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
      const baseMain = this.buildMainRow(mi);
      const mainKey = `main:${baseMain.id}`;
      const mainRow = this.mergeRow(baseMain, mainKey);
      if (qMain && !this.rowMatches(mainRow, qMain)) continue;

      out.push({
        kind: 'main',
        key: mainKey,
        level: 1,
        row: mainRow,
        canonicalRowId: baseMain.id,
        mainPos,
      });

      if (!openMain[baseMain.id]) continue;

      for (const section of SECTION_META) {
        const secKey = this.sectionKey(baseMain.id, section.id);
        const qSec = (this.sectionSearch()[secKey] ?? '').trim().toLowerCase();
        const jOrder = this.l2OrderSnapshot(secKey, l2Count);

        const js = jOrder.filter((j) => {
          if (!qSec) return true;
          const baseL2 = this.buildChildRow(baseMain.id, section.id, j, 2);
          const l2Key = `l2:${baseMain.id}:${section.id}:${baseL2.id}`;
          const l2Merged = this.mergeRow(baseL2, l2Key);
          return this.rowMatches(l2Merged, qSec);
        });

        out.push({
          kind: 'section',
          key: `sec:${secKey}`,
          level: 2,
          sectionId: section.id,
          parentMainId: baseMain.id,
          title: section.title,
          count: qSec ? js.length : l2Count,
        });

        if (!openSection[secKey]) continue;

        let l2Pos = 0;
        for (const j of jOrder) {
          const baseL2 = this.buildChildRow(baseMain.id, section.id, j, 2);
          const l2NodeKey = `l2:${baseMain.id}:${section.id}:${baseL2.id}`;
          const l2Row = this.mergeRow(baseL2, l2NodeKey);
          if (qSec && !this.rowMatches(l2Row, qSec)) continue;

          out.push({
            kind: 'data',
            key: l2NodeKey,
            level: 2,
            row: l2Row,
            canonicalRowId: baseL2.id,
            parentMainId: baseMain.id,
            parentSectionId: section.id,
            l2Pos,
            l2SecKey: secKey,
          });
          l2Pos += 1;

          const l2ToggleKey = this.level2RowKey(baseMain.id, section.id, baseL2.id);
          if (!openL2[l2ToggleKey]) continue;

          const l3SecKey = this.level3SectionKey(baseMain.id, section.id, baseL2.id);
          const qL3 = (this.level3Search()[l3SecKey] ?? '').trim().toLowerCase();
          const kOrder = this.l3OrderSnapshot(l3SecKey, l3Count);
          const ks = kOrder.filter((k) => {
            if (!qL3) return true;
            const baseL3 = this.buildGrandChildRow(baseMain.id, section.id, j, k);
            const l3NodeKey = `l3:${baseMain.id}:${section.id}:${j}:${baseL3.id}`;
            const l3Merged = this.mergeRow(baseL3, l3NodeKey);
            return this.rowMatches(l3Merged, qL3);
          });

          out.push({
            kind: 'section',
            key: `sec3:${l3SecKey}`,
            level: 3,
            sectionId: section.id,
            parentMainId: baseMain.id,
            parentRowId: baseL2.id,
            title: `${section.title} Details`,
            count: qL3 ? ks.length : l3Count,
          });

          if (!openL3Sec[l3SecKey]) continue;

          let l3Pos = 0;
          for (const k of kOrder) {
            const baseL3 = this.buildGrandChildRow(baseMain.id, section.id, j, k);
            const l3NodeKey = `l3:${baseMain.id}:${section.id}:${j}:${baseL3.id}`;
            const l3Row = this.mergeRow(baseL3, l3NodeKey);
            if (qL3 && !this.rowMatches(l3Row, qL3)) continue;
            out.push({
              kind: 'data',
              key: l3NodeKey,
              level: 3,
              row: l3Row,
              canonicalRowId: baseL3.id,
              parentMainId: baseMain.id,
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

  readonly virtualHeight = computed(() => this.allNodes().length * this.viewportRowPx);

  readonly visibleNodes = computed<VirtualNode[]>(() => {
    const nodes = this.allNodes();
    if (!nodes.length) return [];
    const rowH = this.viewportRowPx;
    const st = this.scrollTop();
    const vh = this.viewportHeight();
    const bottom = st + vh;
    const o = this.overscanCount;

    let startIdx = 0;
    for (let i = 0; i < nodes.length; i++) {
      const top = i * rowH;
      if (top + rowH > st) {
        startIdx = Math.max(0, i - o);
        break;
      }
    }

    let endIdx = startIdx;
    for (let i = startIdx; i < nodes.length; i++) {
      const top = i * rowH;
      if (top >= bottom) {
        endIdx = Math.max(startIdx, i - 1);
        break;
      }
      endIdx = i;
    }
    endIdx = Math.min(nodes.length - 1, endIdx + o);

    const out: VirtualNode[] = [];
    for (let i = startIdx; i <= endIdx; i++) {
      out.push({
        node: nodes[i]!,
        index: i,
        top: i * rowH,
      });
    }
    return out;
  });

  readonly visibleCount = computed(() => Math.max(1, this.allNodes().length));

  /** Used by template so `activeCell` is read once per check (reliable with OnPush + virtual @for). */
  isActiveCell(nodeKey: string, columnId: UltraEditableColId): boolean {
    const a = this.activeCell();
    return a !== null && a.nodeKey === nodeKey && a.columnId === columnId;
  }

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

    this.destroyRef.onDestroy(() => {
        this.resizeCleanup?.();
        this.resizeObserver?.disconnect();
    });
  }

  ngAfterViewInit() {
    if (typeof window !== 'undefined') {
        const vp = this.viewportRef()?.nativeElement;
        if (vp) {
            this.resizeObserver = new ResizeObserver((entries) => {
                for (let entry of entries) {
                    this.viewportHeight.set(entry.contentRect.height);
                }
            });
            this.resizeObserver.observe(vp);
            
            // Initial height
            this.viewportHeight.set(vp.clientHeight || 740);
        }
    }
  }

  onScroll(event: Event): void {
      const element = event.target as HTMLElement;
      this.scrollTop.set(element.scrollTop);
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
      if (next.likelihood !== undefined && !RATING_TYPES.includes(next.likelihood as RatingTone)) {
        delete next.likelihood;
      }
      if (next.impact !== undefined && !RATING_TYPES.includes(next.impact as RatingTone)) {
        delete next.impact;
      }
      return { ...m, [nodeKey]: next };
    });
  }

  typeLabel(type: RiskTone): string {
    return ULTRA_RISK_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
  }

  ratingLabel(rating: RatingTone): string {
    return ULTRA_RATING_OPTIONS.find((o) => o.value === rating)?.label ?? rating;
  }

  onUltraCellClick(ev: MouseEvent, nodeKey: string, columnId: UltraEditableColId): void {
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
    // Defer so the focused cell’s blur → commit runs first; clearing activeCell destroys the input.
    queueMicrotask(() => {
      this.activeCell.set(null);
    });
  }

  updateMainCount(v: string): void {
    this.mainRowCount.set(this.sanitizeCount(v, 1, 100000));
  }

  updateLevel2Count(v: string): void {
    this.level2RowsPerSection.set(this.sanitizeCount(v, 0, 1000));
  }

  updateLevel3Count(v: string): void {
    this.level3RowsPerExpandedLevel2.set(this.sanitizeCount(v, 0, 500));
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

  startResize(ev: MouseEvent, col: ColKey): void {
    ev.preventDefault();
    ev.stopPropagation();
    const startX = ev.clientX;
    const startW = this.colWidths()[col];
    const wide = col === 'name' || col === 'notes' || col === 'desc';
    const minW = wide ? 120 : 48;
    const maxW = wide ? 560 : 420;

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
      r.status,
      r.priority,
      r.likelihood,
      r.impact,
      r.strategy,
      r.reviewDate,
      r.reviewer,
      r.source,
      r.notes,
      this.stripHtml(r.description),
      r.referenceId,
    ]
      .join(' ')
      .toLowerCase();
    return t.includes(q);
  }

  private stripHtml(html: string): string {
    return html.replace(/<[^>]+>/g, ' ');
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
    const id = `UR-${3700 + index}`;
    const type = RISK_TYPES[index % RISK_TYPES.length];
    const residual = RATING_TYPES[(index * 3 + 1) % RATING_TYPES.length];
    const inherent = RATING_TYPES[(index * 5 + 2) % RATING_TYPES.length];
    const dueDate = this.makeDate(index);
    const likelihood = RATING_TYPES[(index * 2 + 3) % RATING_TYPES.length];
    const impact = RATING_TYPES[(index * 7 + 1) % RATING_TYPES.length];
    return {
      id,
      name: `Ultra Risk ${130 + index}`,
      type,
      residual,
      inherent,
      department: DEPARTMENTS[index % DEPARTMENTS.length] ?? 'Finance',
      owner: OWNER_NAMES[index % OWNER_NAMES.length] ?? 'Daniel Kim',
      dueDate,
      status: ULTRA_STATUS_OPTIONS[index % ULTRA_STATUS_OPTIONS.length]!.value,
      priority: ULTRA_PRIORITY_OPTIONS[index % ULTRA_PRIORITY_OPTIONS.length]!.value,
      likelihood,
      impact,
      strategy: STRATEGY_PRESETS[index % STRATEGY_PRESETS.length]!,
      reviewDate: this.makeDate(index + 40),
      reviewer: OWNER_NAMES[(index + 3) % OWNER_NAMES.length] ?? 'Daniel Kim',
      source: SOURCE_PRESETS[index % SOURCE_PRESETS.length]!,
      notes: `Assessment note ${index + 1}`,
      description:
        index % 5 === 0
          ? '<p>Brief note.</p>'
          : `<p><strong>Assessment ${index}:</strong> Rich text with <em>emphasis</em> and enough copy to exceed two lines when clamped in the grid.</p><ul><li>Gap</li><li>Exposure</li></ul>`,
      referenceId: `REF-${4200 + index}`,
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
    const likelihood = RATING_TYPES[(seed + 5) % RATING_TYPES.length] ?? 'low';
    const impact = RATING_TYPES[(seed + 6) % RATING_TYPES.length] ?? 'low';
    return {
      id: `${mainRowId}-${sectionId}-${childIndex + 1}`,
      name: `${this.prettySection(sectionId)} item ${childIndex + 1}`,
      type,
      residual,
      inherent,
      department: DEPARTMENTS[(seed + 3) % DEPARTMENTS.length] ?? 'Finance',
      owner: OWNER_NAMES[(seed + 4) % OWNER_NAMES.length] ?? 'Daniel Kim',
      dueDate: this.makeDate(seed + childIndex),
      status: ULTRA_STATUS_OPTIONS[seed % ULTRA_STATUS_OPTIONS.length]!.value,
      priority: ULTRA_PRIORITY_OPTIONS[(seed + 1) % ULTRA_PRIORITY_OPTIONS.length]!.value,
      likelihood,
      impact,
      strategy: STRATEGY_PRESETS[(seed + 2) % STRATEGY_PRESETS.length]!,
      reviewDate: this.makeDate(seed + childIndex + 15),
      reviewer: OWNER_NAMES[(seed + 5) % OWNER_NAMES.length] ?? 'Daniel Kim',
      source: SOURCE_PRESETS[(seed + 3) % SOURCE_PRESETS.length]!,
      notes: `L2 note ${childIndex + 1}`,
      description: `<p><strong>${this.prettySection(sectionId)}</strong> — item ${childIndex + 1}. Review context and rationale with <em>highlighted</em> terms when the text runs long.</p>`,
      referenceId: `REF-${seed % 9000}-${childIndex}`,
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
    const likelihood = RATING_TYPES[(seed + 4) % RATING_TYPES.length] ?? 'low';
    const impact = RATING_TYPES[(seed + 5) % RATING_TYPES.length] ?? 'medium';
    return {
      id: `${mainRowId}-${sectionId}-${level2Index + 1}-${level3Index + 1}`,
      name: `Detail ${level3Index + 1} for ${this.prettySection(sectionId)} ${level2Index + 1}`,
      type,
      residual,
      inherent,
      department: DEPARTMENTS[(seed + 5) % DEPARTMENTS.length] ?? 'Operations',
      owner: OWNER_NAMES[(seed + 6) % OWNER_NAMES.length] ?? 'Brooke Hart',
      dueDate: this.makeDate(seed + level3Index + 9),
      status: ULTRA_STATUS_OPTIONS[(seed + 2) % ULTRA_STATUS_OPTIONS.length]!.value,
      priority: ULTRA_PRIORITY_OPTIONS[(seed + 4) % ULTRA_PRIORITY_OPTIONS.length]!.value,
      likelihood,
      impact,
      strategy: STRATEGY_PRESETS[(seed + 1) % STRATEGY_PRESETS.length]!,
      reviewDate: this.makeDate(seed + level3Index + 20),
      reviewer: OWNER_NAMES[(seed + 7) % OWNER_NAMES.length] ?? 'Brooke Hart',
      source: SOURCE_PRESETS[(seed + 2) % SOURCE_PRESETS.length]!,
      notes: `L3 detail ${level3Index + 1}`,
      description: `<p>L3 detail ${level3Index + 1}: nested <strong>finding</strong> and mitigation notes.</p>`,
      referenceId: `REF-L3-${seed % 5000}-${level3Index}`,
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
