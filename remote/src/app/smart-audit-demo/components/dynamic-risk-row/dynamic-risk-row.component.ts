import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type {
  ColumnSchema,
  NestedSectionId,
  OptionsPool,
  RowData,
  TableSchema,
} from '../../models/risk-table.models';
import { DynamicCellHostComponent } from '../dynamic-cell-host/dynamic-cell-host.component';

@Component({
  selector: 'app-dynamic-risk-row',
  standalone: true,
  imports: [DynamicCellHostComponent],
  templateUrl: './dynamic-risk-row.component.html',
  styleUrl: './dynamic-risk-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicRiskRowComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly row = input.required<RowData>();
  readonly schema = input.required<TableSchema>();
  readonly optionsPool = input.required<OptionsPool>();

  readonly enableRowReorder = input(false);
  readonly draggingRowId = input<string | null>(null);
  readonly dropInsert = input<{ targetId: string; before: boolean } | null>(null);
  /** Source row while pointer-dragging (Monday-style placeholder). */
  readonly isDragSource = input(false);

  readonly showExpand = input(false);
  readonly expanded = input(false);
  readonly selected = input(false);

  readonly activeEdit = input<{
    rowId: string;
    columnId: string;
  } | null>(null);

  readonly toggleExpand = output<void>();
  readonly toggleSelect = output<boolean>();
  readonly cellActivate = output<{ columnId: string }>();
  readonly cellValueChange = output<{ columnId: string; value: unknown }>();
  readonly cellCommit = output<{ columnId: string; value: unknown }>();
  readonly quickAddCreate = output<{ rowId: string; sectionId: NestedSectionId }>();

  /** Grip mousedown — parent runs pointer-based drag (full-row float). */
  readonly gripPointerDown = output<MouseEvent>();
  readonly quickAddOpen = signal(false);
  constructor() {
    this.destroyRef.onDestroy(() => this.detachOutsideCloseListener());
  }


  readonly showDropLineBefore = computed(() => {
    const d = this.dropInsert();
    return !!d && d.targetId === this.row().id && d.before;
  });

  readonly showDropLineAfter = computed(() => {
    const d = this.dropInsert();
    return !!d && d.targetId === this.row().id && !d.before;
  });

  isEditing(col: ColumnSchema): boolean {
    const a = this.activeEdit();
    return !!a && a.rowId === this.row().id && a.columnId === col.id;
  }

  onCellClick(col: ColumnSchema, ev: MouseEvent): void {
    if (col.editable === false || col.cellType === 'idLink') {
      return;
    }
    ev.stopPropagation();
    this.cellActivate.emit({ columnId: col.id });
  }

  onGripMouseDown(ev: MouseEvent): void {
    if (!this.enableRowReorder() || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.gripPointerDown.emit(ev);
  }

  toggleQuickAddMenu(ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    const next = !this.quickAddOpen();
    this.quickAddOpen.set(next);
    if (next) this.attachOutsideCloseListener();
    else this.detachOutsideCloseListener();
  }

  onQuickAddSelect(sectionId: NestedSectionId, ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.quickAddOpen.set(false);
    this.detachOutsideCloseListener();
    this.quickAddCreate.emit({ rowId: this.row().id, sectionId });
  }

  private outsideCloseListener: ((e: PointerEvent) => void) | null = null;

  private attachOutsideCloseListener(): void {
    if (this.outsideCloseListener) return;
    this.outsideCloseListener = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && this.host.nativeElement.contains(t)) {
        return;
      }
      this.quickAddOpen.set(false);
      this.detachOutsideCloseListener();
    };
    document.addEventListener('pointerdown', this.outsideCloseListener);
  }

  private detachOutsideCloseListener(): void {
    if (!this.outsideCloseListener) return;
    document.removeEventListener('pointerdown', this.outsideCloseListener);
    this.outsideCloseListener = null;
  }
}
