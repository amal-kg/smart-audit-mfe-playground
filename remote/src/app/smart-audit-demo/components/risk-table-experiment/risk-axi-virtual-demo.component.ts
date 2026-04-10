import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** Column after width + offset resolution (same idea as `axi-table`’s prepared cols). */
export interface RiskAxiPreparedCol {
  key: string;
  title: string;
  width: number;
  offset: number;
  sticky?: boolean;
}

export interface RiskAxiVirtualRow<T = Record<string, unknown>> {
  index: number;
  data: T;
}

/**
 * Port of the `axi-table` virtualization model: one scroll container, inner spacer
 * `height = rowCount × rowHeight`, only `start…end` indices rendered, each row
 * `position: absolute` + `translateY(offset)`, plus horizontal column windowing.
 * @see smart-audit-library-workspace/packages/organism-library/src/lib/axi-table
 */
@Component({
  selector: 'app-risk-axi-virtual-demo',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './risk-axi-virtual-demo.component.html',
  styleUrl: './risk-axi-virtual-demo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskAxiVirtualDemoComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('scrollContainer') scrollContainer!: ElementRef<HTMLElement>;

  @Input({ required: true }) rows!: Record<string, unknown>[];
  @Input({ required: true }) columns!: {
    key: string;
    title: string;
    width: number;
    sticky?: boolean;
  }[];

  @Input() tableHeight = 'min(72vh, 640px)';
  @Input() defaultRowHeight = 40;
  @Input() defaultColWidth = 180;
  @Input() buffer = 30;

  readonly visibleRows = signal<RiskAxiVirtualRow[]>([]);
  readonly visibleCols = signal<RiskAxiPreparedCol[]>([]);

  totalContentHeight = 0;
  totalContentWidth = 0;

  private resizeObserver?: ResizeObserver;
  /** Passive scroll listener cleanup */
  private scrollCleanup?: () => void;
  /** Coalesce scroll work to one read + update per animation frame (avoids blank frames on fast scroll). */
  private viewportScrollRaf = 0;

  private readonly cdr = inject(ChangeDetectorRef);

  constructor() {
    afterNextRender(() => {
      this.totalContentHeight = (this.rows?.length ?? 0) * this.defaultRowHeight;
      this.refreshViewport();
      this.cdr.markForCheck();
    });
  }

  ngAfterViewInit(): void {
    this.totalContentHeight = (this.rows?.length ?? 0) * this.defaultRowHeight;
    this.refreshViewport();
    const el = this.scrollContainer?.nativeElement;
    if (!el) return;
    const onScroll = (): void => this.scheduleViewportRefreshFromScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    this.scrollCleanup = () => el.removeEventListener('scroll', onScroll);
    this.resizeObserver = new ResizeObserver(() => this.refreshViewport());
    this.resizeObserver.observe(el);
    requestAnimationFrame(() => this.refreshViewport());
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['rows'] || changes['columns']) {
      this.totalContentHeight = (this.rows?.length ?? 0) * this.defaultRowHeight;
      queueMicrotask(() => {
        if (this.scrollContainer?.nativeElement) this.refreshViewport();
      });
    }
  }

  ngOnDestroy(): void {
    this.scrollCleanup?.();
    this.scrollCleanup = undefined;
    if (this.viewportScrollRaf) {
      cancelAnimationFrame(this.viewportScrollRaf);
      this.viewportScrollRaf = 0;
    }
    this.resizeObserver?.disconnect();
  }

  private scheduleViewportRefreshFromScroll(): void {
    if (this.viewportScrollRaf) return;
    this.viewportScrollRaf = requestAnimationFrame(() => {
      this.viewportScrollRaf = 0;
      this.refreshViewport();
    });
  }

  private refreshViewport(): void {
    const container = this.scrollContainer?.nativeElement;
    if (!container) return;

    const vw = Math.max(1, container.clientWidth);
    const vh = Math.max(1, container.clientHeight);
    const visibleCols = this.calculateVisibleCols(container.scrollLeft, vw);
    const visibleRows = this.calculateVisibleRows(container.scrollTop, vh, visibleCols);

    this.visibleCols.set(visibleCols);
    this.visibleRows.set(visibleRows);
    this.cdr.markForCheck();
  }

  private getWidth(col: { width?: number }): number {
    return col.width ?? this.defaultColWidth;
  }

  calculateVisibleRows(
    scrollTop: number,
    viewportHeight: number,
    _cols: RiskAxiPreparedCol[],
  ): RiskAxiVirtualRow[] {
    const h = this.defaultRowHeight;
    const start = Math.max(0, Math.floor(scrollTop / h) - this.buffer);
    const end = Math.min(
      this.rows.length,
      Math.ceil((scrollTop + viewportHeight) / h) + this.buffer,
    );

    const result: RiskAxiVirtualRow[] = [];
    for (let i = start; i < end; i++) {
      result.push({ index: i, data: this.rows[i]! });
    }
    return result;
  }

  calculateVisibleCols(scrollLeft: number, viewportWidth: number): RiskAxiPreparedCol[] {
    let totalBaseWidth = 0;
    this.columns.forEach((col) => {
      totalBaseWidth += this.getWidth(col);
    });

    let extraPerCol = 0;
    let remainder = 0;
    if (totalBaseWidth < viewportWidth && this.columns.length > 0) {
      const totalExtra = viewportWidth - totalBaseWidth;
      extraPerCol = Math.floor(totalExtra / this.columns.length);
      remainder = totalExtra % this.columns.length;
    }

    let runningOffset = 0;
    const prepared: RiskAxiPreparedCol[] = this.columns.map((col, index) => {
      const added = totalBaseWidth < viewportWidth ? extraPerCol + (index < remainder ? 1 : 0) : 0;
      const width = this.getWidth(col) + added;
      const current: RiskAxiPreparedCol = {
        key: col.key,
        title: col.title,
        width,
        offset: runningOffset,
        sticky: col.sticky,
      };
      runningOffset += width;
      return current;
    });

    this.totalContentWidth = runningOffset;

    const stickyCols = prepared.filter((col) => col.sticky);
    const xPad = Math.max(400, Math.round(viewportWidth * 0.75));
    const normalCols = prepared.filter(
      (col) =>
        !col.sticky &&
        col.offset + col.width >= scrollLeft - xPad &&
        col.offset <= scrollLeft + viewportWidth + xPad,
    );

    const merged = [...stickyCols, ...normalCols];
    return merged.length > 0 ? merged : prepared;
  }

  rowOffset(index: number): number {
    return index * this.defaultRowHeight;
  }

  displayCell(data: Record<string, unknown>, key: string): string {
    const v = data[key];
    if (v == null) return '';
    return String(v);
  }
}
