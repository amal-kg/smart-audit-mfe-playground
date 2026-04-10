import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  NgZone,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { NgStyle, NgTemplateOutlet } from '@angular/common';
import {
  windowScroll,
  observeWindowOffset,
  observeWindowRect,
  Virtualizer,
  type VirtualItem,
  type VirtualizerOptions,
} from '@tanstack/virtual-core';
import { RiskTanstackItemDirective } from './risk-tanstack-item.directive';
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
  selector: 'app-dynamic-risk-table-tanstack',
  standalone: true,
  imports: [
    DynamicRiskRowComponent,
    NgTemplateOutlet,
    NgStyle,
    RiskGridSkeletonBodyComponent,
    RiskTanstackItemDirective,
  ],
  templateUrl: './dynamic-risk-table-tanstack.component.html',
  styleUrl: './dynamic-risk-table-tanstack.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicRiskTableTanstackComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ngZone = inject(NgZone);

  private pointerUnsub: (() => void) | null = null;
  private floatEl: HTMLDivElement | null = null;

  readonly scrollHostRef = viewChild<ElementRef<HTMLElement>>('scrollHost');
  readonly mirrorHostRef = viewChild<ElementRef<HTMLElement>>('mirrorH');
  readonly tanstackScrollRef = viewChild<ElementRef<HTMLDivElement>>('tanstackScroll');

  /**
   * When true and the table is a good fit (see `useVirtualScrollBody`), body rows use
   * TanStack variable-height virtual scroll; nested content renders inline under the expanded row.
   */
  readonly enableVirtualScroll = input(true);
  /**
   * Row count at which TanStack window virtualization turns on. Below this, the table renders
   * all rows like the classic table (fast for ~200–500 rows, no virtualizer init / scroll-sync
   * glitches). At 5k–10k rows, keep this at 500 (or lower only if you accept heavier DOM).
   */
  readonly virtualScrollMinRows = input(500);
  /** Must match rendered row line height (padding + border + cell min-height). */
  readonly virtualRowHeightPx = input(44);
  /** Wider vertical buffer = fewer empty frames during fast window scroll (more DOM rows). */
  readonly virtualMinBufferPx = input(200);
  readonly virtualMaxBufferPx = input(420);
  /** CSS height for the vertical scrollport (e.g. min(70vh, 720px)). */
  readonly virtualViewportHeight = input('min(70vh, 720px)');
  /**
   * Rough height (px) added to estimates when a row is expanded, before DOM measurement.
   * Tune to match nested table-section panels for smoother scrollToIndex.
   */
  readonly expandedNestedEstimatePx = input(480);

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

  readonly useVirtualScrollBody = computed(() => {
    if (!this.enableVirtualScroll()) return false;
    if (this.rows().length < this.virtualScrollMinRows()) return false;
    return true;
  });

  /**
   * Stable fingerprint for TanStack options: limits `setOptions` / `_willUpdate` churn when unrelated
   * parent inputs re-run. Uses row count + edge/middle row ids + expand keys + size inputs.
   */
  private readonly tanstackSyncDeps = computed(() => {
    const rows = this.rows();
    let rowFp: string;
    if (rows.length === 0) {
      rowFp = '0';
    } else {
      const last = rows.length - 1;
      const mid = Math.floor(last / 2);
      rowFp = `${rows.length}:${rows[0]!.id}:${rows[mid]!.id}:${rows[last]!.id}`;
    }
    const exp = this.expandedMap();
    const expandFp = Object.keys(exp)
      .filter((k) => exp[k])
      .sort()
      .join(',');
    return [
      rowFp,
      expandFp,
      this.showExpandColumn(),
      this.rowExpandTemplate() != null,
      this.virtualRowHeightPx(),
      this.expandedNestedEstimatePx(),
      this.virtualMaxBufferPx(),
      this.virtualMinBufferPx(),
    ].join('|');
  });

  /** TanStack list: visible items + total scroll height (updated in `onChange`, zone runs). */
  readonly tanstackVirtualItems = signal<VirtualItem[]>([]);
  readonly tanstackTotalSizePx = signal(0);
  /**
   * Same value as Virtualizer `scrollMargin` (document Y of the list top). `VirtualItem.start`
   * is in document space for window scroll; transforms are relative to `.risk-grid-tanstack-inner`,
   * so the template uses `translateY(vi.start - tanstackScrollMarginPx())`.
   */
  readonly tanstackScrollMarginPx = signal(0);
  /** True while virtual range is sparse or the list is still settling (drives viewport skeleton). */
  readonly showVirtualSkeleton = signal(false);

  /** Full body skeleton (e.g. remote page load) — replaces virtual/classic body until cleared. */
  readonly showBodySkeleton = input(false);

  /** Row count for {@link showBodySkeleton} (Syncfusion-style pill grid). */
  readonly bodySkeletonRows = 12;

  readonly bodySkeletonTotalHeightPx = computed(
    () => this.bodySkeletonRows * this.virtualRowHeightPx(),
  );

  /**
   * Window virtual scroll inner height. `tanstackTotalSizePx` is 0 until the virtualizer’s first
   * measurement — if we use that alone, the body is 0px tall (blank), which is especially visible
   * on nested tables inside expanded rows.
   */
  readonly tanstackInnerHeightPx = computed(() => {
    if (this.showBodySkeleton()) return this.bodySkeletonTotalHeightPx();
    const measured = this.tanstackTotalSizePx();
    if (measured > 0) return measured;
    const n = this.rows().length;
    if (n === 0) return 0;
    return n * this.virtualRowHeightPx();
  });

  /** Row count for remote-load + fast-scroll skeleton bodies. */
  readonly virtualSkeletonBodyRows = 12;

  /**
   * Pill skeleton during fast scroll / sparse virtual range, or before first `getTotalSize()`.
   */
  readonly showVirtualSkeletonLayer = computed(() => {
    if (this.showVirtualSkeleton()) return true;
    if (!this.useVirtualScrollBody()) return false;
    if (this.showBodySkeleton()) return false;
    if (this.rows().length === 0) return false;
    return this.tanstackTotalSizePx() === 0;
  });

  private readonly virtualSkeletonOverlayRect = signal<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  readonly virtualSkeletonOverlayStyle = computed((): Record<string, string> => {
    const r = this.virtualSkeletonOverlayRect();
    if (!r || r.width <= 0 || r.height <= 0) {
      return { visibility: 'hidden', pointerEvents: 'none' };
    }
    return {
      position: 'fixed',
      top: `${r.top}px`,
      left: `${r.left}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      zIndex: '1',
      boxSizing: 'border-box',
      overflow: 'hidden',
      pointerEvents: 'none',
      background: '#ffffff',
    };
  });

  readonly virtualSkeletonFastScrollRowCount = computed(() => {
    const r = this.virtualSkeletonOverlayRect();
    const rowH = Math.max(1, this.virtualRowHeightPx());
    if (!r || r.height <= 0) return this.virtualSkeletonBodyRows;
    return Math.min(
      100,
      Math.max(this.virtualSkeletonBodyRows, Math.ceil(r.height / rowH) + 2),
    );
  });

  /** Set when the virtualizer is live (template binds `[riskTanstackItem]`). */
  tanstackVirtualizer: Virtualizer<Window, Element> | null = null;

  private tanstackV: Virtualizer<Window, Element> | null = null;
  private tanstackUnmount: (() => void) | null = null;
  private lastTanstackScrollExpandId: string | null = null;
  private windowResizeCleanup?: () => void;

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
      this.windowResizeCleanup?.();
      this.windowResizeCleanup = undefined;
      this.destroyTanstack();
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

    effect(() => {
      const use = this.useVirtualScrollBody();
      if (!use) {
        this.destroyTanstack();
        return;
      }
      void this.tanstackSyncDeps();
      queueMicrotask(() => this.syncTanstack());
    });

    effect(() => {
      if (!this.useVirtualScrollBody() || !this.showVirtualSkeletonLayer()) return;
      queueMicrotask(() => this.refreshVirtualSkeletonOverlayRect());
    });

    afterNextRender(() => {
      if (typeof window !== 'undefined' && !this.windowResizeCleanup) {
        const onResize = (): void => {
          this.syncTanstack();
          this.refreshVirtualSkeletonOverlayRect();
        };
        window.addEventListener('resize', onResize, { passive: true });
        this.windowResizeCleanup = () => window.removeEventListener('resize', onResize);
      }
      this.syncTanstack();
      queueMicrotask(() => this.refreshVirtualSkeletonOverlayRect());
    });

    effect(() => {
      if (!this.useVirtualScrollBody()) {
        this.lastTanstackScrollExpandId = null;
        return;
      }
      if (!this.showExpandColumn() || !this.rowExpandTemplate()) {
        this.lastTanstackScrollExpandId = null;
        return;
      }
      const row = this.firstExpandedRow();
      const id = row?.id ?? null;
      if (!id) {
        this.lastTanstackScrollExpandId = null;
        return;
      }
      if (id === this.lastTanstackScrollExpandId) return;
      this.lastTanstackScrollExpandId = id;
      const idx = this.rows().findIndex((r) => r.id === id);
      if (idx < 0 || !this.tanstackV) return;
      queueMicrotask(() => {
        this.tanstackV?.scrollToIndex(idx, { align: 'start', behavior: 'smooth' });
      });
    });
  }

  onHostHScroll(): void {
    this.syncMirrorToHost();
    this.refreshVirtualSkeletonOverlayRect();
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

  rowAtIndex(index: number): RowData | undefined {
    return this.rows()[index];
  }

  /** Avoid 0-height rows during recycle before ResizeObserver measures. */
  virtualItemMinHeightPx(vi: VirtualItem): number {
    const base = this.virtualRowHeightPx();
    return Math.max(vi.size > 0 ? vi.size : base, base);
  }

  private firstExpandedRow(): RowData | null {
    if (!this.showExpandColumn() || !this.rowExpandTemplate()) return null;
    const m = this.expandedMap();
    for (const r of this.rows()) {
      if (m[r.id]) return r;
    }
    return null;
  }

  /**
   * Extra rows above/below the viewport. Larger values reduce empty frames during fast
   * wheel / trackpad scroll; cost is more DOM nodes off-screen.
   */
  private tanstackOverscan(): number {
    const h = Math.max(1, this.virtualRowHeightPx());
    const minBuf = this.virtualMinBufferPx();
    const maxBuf = this.virtualMaxBufferPx();
    const combined = Math.ceil((minBuf + maxBuf) / h);
    return Math.max(32, Math.min(140, Math.ceil(combined * 2.5)));
  }

  private static readonly SKELETON_SPARSE_SYNC = 6;

  private shouldShowVirtualSkeleton(
    inst: Virtualizer<Window, Element>,
    items: VirtualItem[],
    sync: boolean,
  ): boolean {
    if (this.rows().length === 0) return false;
    if (inst.isScrolling) return true;
    const n = items.length;
    if (n === 0) return true;
    if (sync && n < DynamicRiskTableTanstackComponent.SKELETON_SPARSE_SYNC) return true;
    return false;
  }

  private refreshVirtualSkeletonOverlayRect(): void {
    if (!this.useVirtualScrollBody()) return;
    const host = this.tanstackScrollRef()?.nativeElement;
    if (!host) {
      this.virtualSkeletonOverlayRect.set(null);
      return;
    }
    const r = host.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      this.virtualSkeletonOverlayRect.set(null);
      return;
    }
    this.virtualSkeletonOverlayRect.set({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  }

  private estimateTanstackRowSize(index: number): number {
    const rows = this.rows();
    const row = rows[index];
    const base = this.virtualRowHeightPx();
    if (!row) return base;
    if (!this.showExpandColumn() || !this.rowExpandTemplate()) return base;
    if (!this.isExpanded(row.id)) return base;
    return base + this.expandedNestedEstimatePx();
  }

  private buildTanstackOptions(): VirtualizerOptions<Window, Element> {
    const scrollMargin = this.getTanstackWindowScrollMargin();
    return {
      count: this.rows().length,
      getScrollElement: () => window,
      estimateSize: (i) => this.estimateTanstackRowSize(i),
      observeElementRect: observeWindowRect,
      observeElementOffset: observeWindowOffset,
      scrollToFn: windowScroll,
      overscan: Math.max(32, this.tanstackOverscan()),
      getItemKey: (i) => this.rows()[i]?.id ?? i,
      scrollMargin,
      /** Slightly longer “scrolling” window reduces measurement thrash on wheel flings. */
      isScrollingResetDelay: 220,
      /** Smooths ResizeObserver + scroll during fast flings (TanStack v3). */
      useAnimationFrameWithResizeObserver: true,
      onChange: (inst, sync) => {
        this.ngZone.run(() => {
          const items = inst.getVirtualItems();
          this.tanstackVirtualItems.set(items);
          this.tanstackTotalSizePx.set(inst.getTotalSize());
          this.showVirtualSkeleton.set(this.shouldShowVirtualSkeleton(inst, items, sync));
        });
        this.refreshVirtualSkeletonOverlayRect();
      },
    };
  }

  private syncTanstack(): void {
    if (!this.useVirtualScrollBody()) return;
    if (typeof window === 'undefined') return;
    const host = this.tanstackScrollRef()?.nativeElement;
    if (!host) return;

    this.tanstackScrollMarginPx.set(this.getTanstackWindowScrollMargin());

    if (!this.tanstackV) {
      this.tanstackV = new Virtualizer(this.buildTanstackOptions());
      this.tanstackVirtualizer = this.tanstackV;
      this.tanstackUnmount = this.tanstackV._didMount();
    } else {
      this.tanstackV.setOptions(this.buildTanstackOptions());
    }
    this.tanstackV._willUpdate();
    this.ngZone.run(() => {
      const items = this.tanstackV!.getVirtualItems();
      this.tanstackVirtualItems.set(items);
      this.tanstackTotalSizePx.set(this.tanstackV!.getTotalSize());
      this.showVirtualSkeleton.set(
        this.shouldShowVirtualSkeleton(this.tanstackV!, items, true),
      );
    });
    this.refreshVirtualSkeletonOverlayRect();
  }

  private getTanstackWindowScrollMargin(): number {
    const host = this.tanstackScrollRef()?.nativeElement;
    if (!host || typeof window === 'undefined') return 0;
    const r = host.getBoundingClientRect();
    return Math.max(0, r.top + window.scrollY);
  }

  private destroyTanstack(): void {
    this.tanstackUnmount?.();
    this.tanstackUnmount = null;
    this.tanstackV = null;
    this.tanstackVirtualizer = null;
    this.tanstackVirtualItems.set([]);
    this.tanstackTotalSizePx.set(0);
    this.tanstackScrollMarginPx.set(0);
    this.showVirtualSkeleton.set(false);
    this.virtualSkeletonOverlayRect.set(null);
  }

  /**
   * Scrolls the virtual list so the row at `index` is in view (e.g. nested table after append).
   */
  scrollRowIndexIntoView(
    index: number,
    align: 'start' | 'center' | 'end' = 'end',
  ): void {
    if (!this.useVirtualScrollBody() || !this.tanstackV) return;
    const max = Math.max(0, this.rows().length - 1);
    const i = Math.max(0, Math.min(index, max));
    this.tanstackV.scrollToIndex(i, { align, behavior: 'auto' });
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
