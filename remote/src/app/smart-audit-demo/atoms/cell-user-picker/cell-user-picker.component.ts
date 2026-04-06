import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import type { UserOption } from '../../models/risk-table.models';

@Component({
  selector: 'app-cell-user-picker',
  standalone: true,
  templateUrl: './cell-user-picker.component.html',
  styleUrl: './cell-user-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellUserPickerComponent {
  readonly value = input<string>('');
  readonly users = input<UserOption[]>([]);
  readonly editing = input(false);
  readonly disabled = input(false);

  readonly valueChange = output<string>();
  readonly commit = output<string>();

  onChange(ev: Event): void {
    const v = (ev.target as HTMLSelectElement).value;
    this.valueChange.emit(v);
    this.commit.emit(v);
  }

  current(): UserOption | undefined {
    return this.users().find((u) => u.id === this.value());
  }
}
