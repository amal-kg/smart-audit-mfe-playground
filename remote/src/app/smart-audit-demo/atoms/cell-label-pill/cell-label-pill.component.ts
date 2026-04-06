import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import type { OptionItem } from '../../models/risk-table.models';

@Component({
  selector: 'app-cell-label-pill',
  standalone: true,
  templateUrl: './cell-label-pill.component.html',
  styleUrl: './cell-label-pill.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellLabelPillComponent {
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

  current(): OptionItem | undefined {
    return this.options().find((o) => o.value === this.value());
  }

  toneClass(): string {
    const t = this.current()?.tone ?? 'blue';
    return `tone-${t}`;
  }
}
