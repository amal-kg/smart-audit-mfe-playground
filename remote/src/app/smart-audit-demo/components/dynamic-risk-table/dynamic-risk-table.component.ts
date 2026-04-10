import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { NgStyle, NgTemplateOutlet } from '@angular/common';
import type {
  ColumnSchema,
  NestedSectionId,
  OptionsPool,
  RowData,
  TableSchema,
} from '../../models/risk-table.models';
import { DynamicRiskRowComponent } from '../dynamic-risk-row/dynamic-risk-row.component';
import { RiskGridSkeletonBodyComponent } from '../risk-grid-skeleton-body/risk-grid-skeleton-body.component';
import {
  applyRiskDragFloatShellStyles,
  buildRowDragFloatTableHtml,
} from '../../utils/row-drag-preview.util';

const KEY_SELECT = '__select';
const KEY_DRAG = '__drag';
const KEY_EXPAND = '__expand';

const DEFAULT_LEAD_PX = { [KEY_SELECT]: 44, [KEY_DRAG]: 32, [KEY_EXPAND]: 40 };

const MIN_LEAD_PX = 28;
const MIN_DATA_PX = 80;
const MAX_COL_PX = 640;

function defaultPxForColumn(c: ColumnSchema): number {
  const w = c.width;
  if (w?.endsWith('px')) {
    const n = parseInt(w, 10);
    if (!Number.isNaN(n)) return n;
  }
  const mw = c.minWidth;
  if (mw) {
    const m = mw.match(/(\d+)px/);
    if (m) return parseInt(m[1], 10);
  }
  return 160;
}

@Component({
  selector: 'app-dynamic-risk-table',
  standalone: true,
  imports: [DynamicRiskRowComponent, NgTemplateOutlet, NgStyle, RiskGridSkeletonBodyComponent],
  templateUrl: './dynamic-risk-table.component.html',
  styleUrl: './dynamic-risk-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicRiskTableComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  private pointerUnsub: (() => void) | null = null;
  private floatEl: HTMLDivElement | null = null;

  readonly scrollHostRef = viewChild<ElementRef<HTMLElement>>('scrollHost');
  readonly mirrorHostRef = viewChild<ElementRef<HTMLElement>>('mirrorH');

  /** Full grid body skeleton (e.g. remote page load) — replaces body rows until cleared. */
  readonly showBodySkeleton = input(false);

  /** Fixed bottom bar synced to `.risk-grid-scroll` — use on long main tables only. */
  readonly enableViewportHScrollMirror = input(false);
  readonly mirrorTrackWidth = signal(0);
  readonly mirrorBarShown = signal(false);
  /** IntersectionObserver: table scrollport visible in viewport */
  private readonly tableIntersecting = signal(false);
  private hScrollSyncing = false;
  private mirrorTeardown: (() => void) | null = null;

  readonly schema = input.required<TableSchema>();
  readonly rows = input.required<RowData[]>();
  readonly optionsPool = input.required<OptionsPool>();

  readonly columnWidthPx = signal<Record<string, number>>({});

  readonly showExpandColumn = input(false);

  readonly allSelected = input(false);

  readonly activeEdit = input<{
    rowId: string;
    columnId: string;
  } | null>(null);

  readonly toggleSelectAll = output<boolean>();
  readonly toggleRowExpand = output<string>();
  readonly toggleRowSelect = output<{ rowId: string; selected: boolean }>();
  readonly cellActivate = output<{
    rowId: string;
    columnId: string;
  }>();
  readonly cellValueChange = output<{
    rowId: string;
    columnId: string;
    value: unknown;
  }>();
  readonly cellCommit = output<{
    rowId: string;
    columnId: string;
    value: unknown;
  }>();
  readonly quickAddRequest = output<{ rowId: string; sectionId: NestedSectionId }>();

  readonly gridTemplateColumns = computed(() => {
    const o = this.columnWidthPx();
    const schema = this.schema();
    const sel = o[KEY_SELECT] ?? DEFAULT_LEAD_PX[KEY_SELECT];
    const drag = o[KEY_DRAG] ?? DEFAULT_LEAD_PX[KEY_DRAG];
    const exp = o[KEY_EXPAND] ?? DEFAULT_LEAD_PX[KEY_EXPAND];
    const cols = schema.columns;
    const dataParts = cols.map((c, i) => {
      const px = o[c.id] ?? defaultPxForColumn(c);
      const clamped = clamp(Math.round(px), MIN_DATA_PX, MAX_COL_PX);
      const isLast = i === cols.length - 1;
      return isLast ? `minmax(${clamped}px, 1fr)` : `${clamped}px`;
    });
    return `${clamp(Math.round(sel), MIN_LEAD_PX, 120)}px ${clamp(Math.round(drag), MIN_LEAD_PX, 120)}px ${clamp(Math.round(exp), MIN_LEAD_PX, 120)}px ${dataParts.join(' ')}`;
  });

  readonly stickyVars = computed(() => {
    const o = this.columnWidthPx();
    const sel = clamp(Math.round(o[KEY_SELECT] ?? DEFAULT_LEAD_PX[KEY_SELECT]), MIN_LEAD_PX, 120);
    const drag = clamp(Math.round(o[KEY_DRAG] ?? DEFAULT_LEAD_PX[KEY_DRAG]), MIN_LEAD_PX, 120);
    const exp = clamp(Math.round(o[KEY_EXPAND] ?? DEFAULT_LEAD_PX[KEY_EXPAND]), MIN_LEAD_PX, 120);
    return {
      '--st-left-0': '0px',
      '--st-left-1': `${sel}px`,
      '--st-left-2': `${sel + drag}px`,
      '--st-left-3': `${sel + drag + exp}px`,
    } as Record<string, string>;
  });

  dataColDefaultPx(col: ColumnSchema): number {
    return defaultPxForColumn(col);
  }

  startResize(event: MouseEvent, key: string, fallbackPx: number): void {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const o = this.columnWidthPx();
    const startW = o[key] ?? fallbackPx;

    const onMove = (e: MouseEvent): void => {
      const delta = e.clientX - startX;
      const min = key.startsWith('__') ? MIN_LEAD_PX : MIN_DATA_PX;
      const max = key.startsWith('__') ? 120 : MAX_COL_PX;
      const next = clamp(startW + delta, min, max);
      this.columnWidthPx.update((m) => ({ ...m, [key]: next }));
    };

    const onUp = (): void => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  readonly expandedMap = input<Record<string, boolean>>({});

  readonly selectedIds = input<Record<string, boolean>>({});

  readonly rowExpandTemplate = input<TemplateRef<{ $implicit: RowData }> | null>(null);

  /** Merged with `{ $implicit: row }` for each expanded row (e.g. parent ids for nested templates). */
  readonly rowExpandTemplateContext = input<Record<string, unknown>>({});

  readonly enableRowReorder = input(false);

  readonly rowReorder = output<{
    draggedId: string;
    targetId: string;
    place: 'before' | 'after';
  }>();
  /** Optional row ids outside this table that can accept a drop (cross-table move). */
  readonly externalDropRowIds = input<string[]>([]);
  readonly externalRowDrop = output<{
    draggedId: string;
    targetId: string;
    place: 'before' | 'after';
  }>();

  readonly draggingRowId = signal<string | null>(null);

  readonly dropHover = signal<{ targetId: string; before: boolean } | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelPointerDrag();
      this.teardownViewportHScrollMirror();
    });

    effect(() => {
      if (!this.enableViewportHScrollMirror()) {
        this.teardownViewportHScrollMirror();
        return;
      }
      this.rows();
      this.columnWidthPx();
      queueMicrotask(() => this.refreshViewportHScrollMirror());
    });
  }

  onHostHScroll(): void {
    this.syncMirrorToHost();
  }

  onMirrorHScroll(): void {
    const scroll = this.scrollHostRef()?.nativeElement;
    const mirror = this.mirrorHostRef()?.nativeElement;
    if (!scroll || !mirror) return;
    if (this.hScrollSyncing) return;
    this.hScrollSyncing = true;
    scroll.scrollLeft = mirror.scrollLeft;
    this.hScrollSyncing = false;
  }

  private syncMirrorToHost(): void {
    const scroll = this.scrollHostRef()?.nativeElement;
    const mirror = this.mirrorHostRef()?.nativeElement;
    if (!scroll || !mirror) return;
    if (this.hScrollSyncing) return;
    this.hScrollSyncing = true;
    mirror.scrollLeft = scroll.scrollLeft;
    this.hScrollSyncing = false;
  }

  private refreshViewportHScrollMirror(): void {
    if (!this.enableViewportHScrollMirror()) return;
    const scroll = this.scrollHostRef()?.nativeElement;
    if (!scroll) return;
    if (!this.mirrorTeardown) {
      this.setupViewportHScrollMirror();
    }
    this.updateMirrorMetrics();
  }

  private setupViewportHScrollMirror(): void {
    const scroll = this.scrollHostRef()?.nativeElement;
    if (!scroll || this.mirrorTeardown) return;

    const onWinResize = (): void => this.updateMirrorMetrics();
    window.addEventListener('resize', onWinResize, { passive: true });

    const ro = new ResizeObserver(() => this.updateMirrorMetrics());
    ro.observe(scroll);

    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[0];
        this.tableIntersecting.set(!!e?.isIntersecting);
        this.updateMirrorVisibility();
      },
      { root: null, threshold: 0, rootMargin: '0px' },
    );
    io.observe(scroll);

    this.mirrorTeardown = () => {
      window.removeEventListener('resize', onWinResize);
      ro.disconnect();
      io.disconnect();
      this.mirrorTeardown = null;
    };
  }

  private teardownViewportHScrollMirror(): void {
    this.mirrorTeardown?.();
    this.tableIntersecting.set(false);
    this.mirrorBarShown.set(false);
    this.mirrorTrackWidth.set(0);
  }

  private updateMirrorMetrics(): void {
    const scroll = this.scrollHostRef()?.nativeElement;
    if (!scroll) return;
    this.mirrorTrackWidth.set(scroll.scrollWidth);
    this.updateMirrorVisibility();
    this.syncMirrorToHost();
  }

  private updateMirrorVisibility(): void {
    const scroll = this.scrollHostRef()?.nativeElement;
    if (!scroll) {
      this.mirrorBarShown.set(false);
      return;
    }
    const overflow = scroll.scrollWidth > scroll.clientWidth + 1;
    this.mirrorBarShown.set(overflow && this.tableIntersecting());
  }

  isExpanded(rowId: string): boolean {
    return !!this.expandedMap()[rowId];
  }

  isRowSelected(rowId: string): boolean {
    return !!this.selectedIds()[rowId];
  }

  expandOutletContext(row: RowData): { $implicit: RowData } & Record<string, unknown> {
    return { $implicit: row, ...this.rowExpandTemplateContext() };
  }

  onGripPointerDown(ev: MouseEvent, row: RowData): void {
    if (!this.enableRowReorder()) return;
    if (this.pointerUnsub) return;
    this.startPointerRowDrag(ev, row);
  }

  private startPointerRowDrag(ev: MouseEvent, row: RowData): void {
    const grid = this.host.nativeElement.querySelector('.risk-grid') as HTMLElement | null;
    if (!grid) return;

    const gridRect = grid.getBoundingClientRect();
    const w = Math.max(320, Math.min(gridRect.width, window.innerWidth - 24));

    const float = document.createElement('div');
    this.floatEl = float;
    float.className = 'risk-drag-float';
    float.style.width = `${w}px`;
    float.innerHTML = buildRowDragFloatTableHtml(
      row,
      this.schema(),
      this.optionsPool(),
      this.showExpandColumn(),
    );
    applyRiskDragFloatShellStyles(float);
    document.body.appendChild(float);

    float.style.position = 'fixed';
    float.style.left = '0';
    float.style.top = '0';
    float.style.zIndex = '100000';
    float.style.pointerEvents = 'none';
    float.style.willChange = 'transform';

    const offX = 70;
    const offY = 22;

    const moveFloat = (clientX: number, clientY: number): void => {
      float.style.transform = `translate(${clientX - offX}px, ${clientY - offY}px) rotate(2deg)`;
    };
    moveFloat(ev.clientX, ev.clientY);

    this.draggingRowId.set(row.id);
    this.dropHover.set(null);
    document.body.style.userSelect = 'none';

    const onMove = (e: PointerEvent): void => {
      moveFloat(e.clientX, e.clientY);
      const els = document.elementsFromPoint(e.clientX, e.clientY);
      let hit: HTMLElement | null = null;
      for (const el of els) {
        if (el instanceof HTMLElement && el.hasAttribute('data-row-id')) {
          hit = el;
          break;
        }
      }
      if (!hit) {
        this.dropHover.set(null);
        return;
      }
      const rid = hit.getAttribute('data-row-id')!;
      if (rid === row.id) {
        this.dropHover.set(null);
        return;
      }
      const isInternalTarget = this.rows().some((r) => r.id === rid);
      const isExternalTarget = this.externalDropRowIds().includes(rid);
      if (!isInternalTarget && !isExternalTarget) {
        this.dropHover.set(null);
        return;
      }
      const r = hit.getBoundingClientRect();
      const before = e.clientY < r.top + r.height / 2;
      this.dropHover.set({ targetId: rid, before });
    };

    let finished = false;
    const onUp = (): void => {
      if (finished) return;
      finished = true;
      const drop = this.dropHover();
      this.cancelPointerDrag();
      if (!drop || drop.targetId === row.id) return;
      const payload = {
        draggedId: row.id,
        targetId: drop.targetId,
        place: drop.before ? 'before' : 'after',
      } as const;
      if (this.rows().some((r) => r.id === drop.targetId)) {
        this.rowReorder.emit(payload);
      } else if (this.externalDropRowIds().includes(drop.targetId)) {
        this.externalRowDrop.emit(payload);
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

  private cancelPointerDrag(): void {
    this.pointerUnsub?.();
    this.pointerUnsub = null;
    this.floatEl?.remove();
    this.floatEl = null;
    this.draggingRowId.set(null);
    this.dropHover.set(null);
    document.body.style.userSelect = '';
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
