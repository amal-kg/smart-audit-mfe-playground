import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import type { OptionItem } from '../../models/risk-table.models';

@Component({
  selector: 'app-cell-status-pill',
  standalone: true,
  templateUrl: './cell-status-pill.component.html',
  styleUrl: './cell-status-pill.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellStatusPillComponent {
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

  ratingClass(): string {
    const v = this.value();
    if (v === 'low') return 'rating-low';
    if (v === 'medium') return 'rating-medium';
    if (v === 'high') return 'rating-high';
    if (v === 'critical') return 'rating-critical';
    return 'rating-medium';
  }
}
