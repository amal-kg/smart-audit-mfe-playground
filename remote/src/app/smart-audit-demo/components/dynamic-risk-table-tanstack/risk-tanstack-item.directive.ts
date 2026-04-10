import {
  AfterViewInit,
  Directive,
  ElementRef,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
} from '@angular/core';
import type { Virtualizer } from '@tanstack/virtual-core';

/**
 * Registers each virtual row wrapper with TanStack {@link Virtualizer.measureElement}
 * so expanded (variable-height) rows get correct sizes.
 *
 * When Angular reuses the same host element for another virtual index (common when
 * scrolling), `ngAfterViewInit` does not run again — we re-measure in `ngOnChanges`
 * so `data-index` and TanStack’s ResizeObserver stay aligned with the new row.
 */
@Directive({
  selector: '[riskTanstackItem]',
  standalone: true,
})
export class RiskTanstackItemDirective implements AfterViewInit, OnChanges, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);

  @Input({ required: true }) riskTanstackItem!: Virtualizer<Window, Element>;
  @Input({ required: true }) itemIndex!: number;

  ngOnChanges(changes: SimpleChanges): void {
    const idx = changes['itemIndex'];
    const tv = changes['riskTanstackItem'];
    if (idx && !idx.firstChange) {
      this.scheduleRemeasure();
      return;
    }
    if (tv && !tv.firstChange) {
      this.scheduleRemeasure();
    }
  }

  ngAfterViewInit(): void {
    this.measureNow();
  }

  ngOnDestroy(): void {
    this.riskTanstackItem?.measureElement(null);
  }

  /**
   * Defer until after projected row content updates for this index (recycle case).
   */
  private scheduleRemeasure(): void {
    queueMicrotask(() => {
      requestAnimationFrame(() => this.measureNow());
    });
  }

  private measureNow(): void {
    const v = this.riskTanstackItem;
    if (!v) return;
    const node = this.el.nativeElement;
    node.setAttribute('data-index', String(this.itemIndex));
    v.measureElement(node);
  }
}
