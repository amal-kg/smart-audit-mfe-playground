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
import type {
  AnyNestedSectionId,
  OptionsPool,
  RowData,
  TableSchema,
} from '../../models/risk-table.models';
import { SectionSearchComponent } from '../../atoms/section-search/section-search.component';
import { AddRowLinkComponent } from '../../atoms/add-row-link/add-row-link.component';
import { DynamicRiskTableComponent } from '../dynamic-risk-table/dynamic-risk-table.component';
import { DynamicRiskTableTanstackComponent } from '../dynamic-risk-table-tanstack/dynamic-risk-table-tanstack.component';

@Component({
  selector: 'app-table-section-panel',
  standalone: true,
  imports: [
    SectionSearchComponent,
    AddRowLinkComponent,
    DynamicRiskTableComponent,
    DynamicRiskTableTanstackComponent,
  ],
  templateUrl: './table-section-panel.component.html',
  styleUrl: './table-section-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableSectionPanelComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private progressiveRaf: number | null = null;

  readonly nestedTanstackRef =
    viewChild<DynamicRiskTableTanstackComponent>('nestedVt');

  readonly title = input.required<string>();
  readonly accent = input.required<'red' | 'green' | 'amber' | 'slate'>();
  readonly sectionId = input.required<AnyNestedSectionId>();

  readonly searchQuery = input('');
  readonly totalRecords = input(0);
  readonly filteredRecords = input(0);

  readonly schema = input.required<TableSchema>();
  readonly rows = input.required<RowData[]>();
  readonly optionsPool = input.required<OptionsPool>();

  readonly selectedIds = input<Record<string, boolean>>({});
  readonly activeEdit = input<{
    rowId: string;
    columnId: string;
  } | null>(null);

  readonly allSelected = input(false);
  readonly externalDropRowIds = input<string[]>([]);

  readonly addLabel = input('+ Add');

  /** When true, sub-table body is visible (not collapsed). */
  readonly bodyExpanded = input(true);

  readonly enableRowReorder = input(true);

  /** Drag handle on the panel header to reorder this sub-table block vertically. */
  readonly enableSectionReorder = input(false);

  /**
   * At or above this row count, the nested grid uses TanStack window virtualization (same idea as
   * the main table’s `virtualScrollMinRows`). Tune per environment: lower = classic DOM sooner
   * (simpler, heavier with 5k+ rows); 500 is a common default for smooth nested tables with large
   * child sets.
   */
  readonly nestedVirtualMinRows = input(500);

  /** After add / quick-add: scroll this row into view once it appears in `rows()`. */
  readonly pendingScrollRowId = input<string | null>(null);

  /** Same as main table: full-body pill skeleton while remote page is loading (optional). */
  readonly showBodySkeleton = input(false);

  /** When true, rows can expand to show `rowExpandTemplate` (e.g. third-level tables). */
  readonly showExpandColumn = input(false);
  readonly expandedMap = input<Record<string, boolean>>({});
  readonly rowExpandTemplate = input<TemplateRef<{ $implicit: RowData }> | null>(null);
  /** Static context merged with `{ $implicit: row }` for each expanded row. */
  readonly rowExpandTemplateContext = input<Record<string, unknown>>({});

  readonly bodyExpandedChange = output<boolean>();
  readonly toggleRowExpand = output<string>();

  readonly searchChange = output<string>();
  readonly addClick = output<void>();
  readonly toggleSelectAll = output<boolean>();
  readonly toggleRowSelect = output<{ rowId: string; selected: boolean }>();
  readonly cellActivate = output<{ rowId: string; columnId: string }>();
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
  readonly rowReorder = output<{
    draggedId: string;
    targetId: string;
    place: 'before' | 'after';
  }>();
  readonly externalRowDrop = output<{
    draggedId: string;
    targetId: string;
    place: 'before' | 'after';
  }>();

  readonly sectionGripPointerDown = output<PointerEvent>();

  /** Progressive rendering avoids UI freeze when opening very large nested tables. */
  readonly renderedRows = signal<RowData[]>([]);
  readonly isProgressivelyRendering = signal(false);
  readonly renderedCount = signal(0);

  readonly useNestedVirtualTable = computed(
    () => this.rows().length >= this.nestedVirtualMinRows(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.clearProgressiveRender());

    effect(() => {
      const id = this.pendingScrollRowId();
      const rowList = this.rows();
      const expanded = this.bodyExpanded();
      if (!id || !expanded) return;
      const idx = rowList.findIndex((r) => r.id === id);
      if (idx < 0) return;
      queueMicrotask(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (this.useNestedVirtualTable()) {
              this.nestedTanstackRef()?.scrollRowIndexIntoView(idx, 'end');
            } else {
              const el = this.hostEl.nativeElement.querySelector(
                `[data-row-id="${CSS.escape(id)}"]`,
              );
              el?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
            }
          });
        });
      });
    });

    effect(() => {
      const allRows = this.rows();
      const expanded = this.bodyExpanded();
      this.clearProgressiveRender();

      if (!expanded) {
        this.renderedRows.set([]);
        this.renderedCount.set(0);
        this.isProgressivelyRendering.set(false);
        return;
      }

      // Large nested tables: TanStack handles DOM; do not progressive-batch.
      if (allRows.length >= this.nestedVirtualMinRows()) {
        this.renderedRows.set([]);
        this.renderedCount.set(0);
        this.isProgressivelyRendering.set(false);
        return;
      }

      // Small lists render immediately; medium lists stream in batches when expand blocks simple path.
      if (allRows.length <= 300) {
        this.renderedRows.set(allRows);
        this.renderedCount.set(allRows.length);
        this.isProgressivelyRendering.set(false);
        return;
      }

      const expandBlocksVirtual =
        this.showExpandColumn() && !!this.rowExpandTemplate();
      if (!expandBlocksVirtual) {
        this.renderedRows.set(allRows);
        this.renderedCount.set(allRows.length);
        this.isProgressivelyRendering.set(false);
        return;
      }

      const firstBatch = 120;
      const step = 220;
      let index = Math.min(firstBatch, allRows.length);
      this.renderedRows.set(allRows.slice(0, index));
      this.renderedCount.set(index);
      this.isProgressivelyRendering.set(index < allRows.length);

      const pump = () => {
        index = Math.min(index + step, allRows.length);
        this.renderedRows.set(allRows.slice(0, index));
        this.renderedCount.set(index);
        const pending = index < allRows.length;
        this.isProgressivelyRendering.set(pending);
        if (pending) {
          this.progressiveRaf = requestAnimationFrame(pump);
        } else {
          this.progressiveRaf = null;
        }
      };
      this.progressiveRaf = requestAnimationFrame(pump);
    });
  }

  toggleBody(): void {
    this.bodyExpandedChange.emit(!this.bodyExpanded());
  }

  onSectionGripPointerDown(ev: PointerEvent): void {
    if (!this.enableSectionReorder()) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.sectionGripPointerDown.emit(ev);
  }

  private clearProgressiveRender(): void {
    if (this.progressiveRaf !== null) {
      cancelAnimationFrame(this.progressiveRaf);
      this.progressiveRaf = null;
    }
  }
}
