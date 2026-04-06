import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import type { NestedSectionId, OptionsPool, RowData, TableSchema } from '../../models/risk-table.models';
import { SectionSearchComponent } from '../../atoms/section-search/section-search.component';
import { AddRowLinkComponent } from '../../atoms/add-row-link/add-row-link.component';
import { DynamicRiskTableComponent } from '../dynamic-risk-table/dynamic-risk-table.component';

@Component({
  selector: 'app-table-section-panel',
  standalone: true,
  imports: [SectionSearchComponent, AddRowLinkComponent, DynamicRiskTableComponent],
  templateUrl: './table-section-panel.component.html',
  styleUrl: './table-section-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableSectionPanelComponent {
  private readonly destroyRef = inject(DestroyRef);
  private progressiveRaf: number | null = null;

  readonly title = input.required<string>();
  readonly accent = input.required<'red' | 'green' | 'amber' | 'slate'>();
  readonly sectionId = input.required<NestedSectionId>();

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

  readonly bodyExpandedChange = output<boolean>();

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

  constructor() {
    this.destroyRef.onDestroy(() => this.clearProgressiveRender());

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

      // Small lists render immediately; large lists stream in batches for smoother UX.
      if (allRows.length <= 300) {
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
