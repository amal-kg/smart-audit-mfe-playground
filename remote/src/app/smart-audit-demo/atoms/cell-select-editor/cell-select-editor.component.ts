import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import type { OptionItem } from '../../models/risk-table.models';

@Component({
  selector: 'app-cell-select-editor',
  standalone: true,
  templateUrl: './cell-select-editor.component.html',
  styleUrl: './cell-select-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellSelectEditorComponent {
  readonly value = input<string>('');
  readonly options = input<OptionItem[]>([]);
  readonly editing = input(false);
  readonly disabled = input(false);

  readonly valueChange = output<string>();
  readonly commit = output<string>();

  onChange(ev: Event): void {
    const v = (ev.target as HTMLSelectElement).value;
    this.valueChange.emit(v);
    this.commit.emit(v);
  }

  labelFor(value: string): string {
    return this.options().find((o) => o.value === value)?.label ?? value;
  }
}
