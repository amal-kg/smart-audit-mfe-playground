import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import type { ColumnSchema, OptionsPool } from '../../models/risk-table.models';
import { CellTextInlineEditorComponent } from '../../atoms/cell-text-inline-editor/cell-text-inline-editor.component';
import { CellSelectEditorComponent } from '../../atoms/cell-select-editor/cell-select-editor.component';
import { CellLabelPillComponent } from '../../atoms/cell-label-pill/cell-label-pill.component';
import { CellStatusPillComponent } from '../../atoms/cell-status-pill/cell-status-pill.component';
import { CellUserPickerComponent } from '../../atoms/cell-user-picker/cell-user-picker.component';
import { CellDateEditorComponent } from '../../atoms/cell-date-editor/cell-date-editor.component';
import { CellIdLinkComponent, type IdLinkValue } from '../../atoms/cell-id-link/cell-id-link.component';

@Component({
  selector: 'app-dynamic-cell-host',
  standalone: true,
  imports: [
    CellTextInlineEditorComponent,
    CellSelectEditorComponent,
    CellLabelPillComponent,
    CellStatusPillComponent,
    CellUserPickerComponent,
    CellDateEditorComponent,
    CellIdLinkComponent,
  ],
  templateUrl: './dynamic-cell-host.component.html',
  styleUrl: './dynamic-cell-host.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DynamicCellHostComponent {
  readonly column = input.required<ColumnSchema>();
  readonly rawValue = input<unknown>(null);
  readonly editing = input(false);
  readonly disabled = input(false);
  readonly optionsPool = input.required<OptionsPool>();

  readonly valueChange = output<unknown>();
  readonly commit = output<unknown>();

  readonly selectOptions = computed(() => {
    const col = this.column();
    const key = col.optionsKey;
    const pool = this.optionsPool();
    if (!key || !pool) return [];
    switch (key) {
      case 'riskTypes':
        return pool.riskTypes;
      case 'residualRatings':
        return pool.residualRatings;
      case 'inherentRatings':
        return pool.inherentRatings;
      case 'departments':
        return pool.departments;
      default:
        return [];
    }
  });

  readonly users = computed(() => this.optionsPool().users);

  readonly idLinkValue = computed((): IdLinkValue | null => {
    const v = this.rawValue();
    if (v && typeof v === 'object' && 'code' in v) {
      return v as IdLinkValue;
    }
    return null;
  });

  readonly stringValue = computed(() => {
    const v = this.rawValue();
    if (v == null || v === undefined) return '';
    return typeof v === 'string' ? v : String(v);
  });

  onTextChange(v: string): void {
    this.valueChange.emit(v);
  }

  onTextCommit(v: string): void {
    this.valueChange.emit(v);
    this.commit.emit(v);
  }

  onUnknownCommit(v: unknown): void {
    this.commit.emit(v);
  }

  onNumberChange(s: string): void {
    const n = Number(s);
    this.valueChange.emit(Number.isFinite(n) ? n : 0);
  }

  onNumberCommit(s: string): void {
    const n = Number(s);
    const val = Number.isFinite(n) ? n : 0;
    this.valueChange.emit(val);
    this.commit.emit(val);
  }
}
