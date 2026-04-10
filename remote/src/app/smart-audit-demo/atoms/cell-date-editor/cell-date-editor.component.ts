import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

@Component({
  selector: 'app-cell-date-editor',
  standalone: true,
  templateUrl: './cell-date-editor.component.html',
  styleUrl: './cell-date-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellDateEditorComponent {
  /** ISO date string yyyy-mm-dd */
  readonly value = input<string>('');
  readonly editing = input(false);
  readonly disabled = input(false);

  readonly valueChange = output<string>();
  readonly commit = output<string>();

  onInput(ev: Event): void {
    const v = (ev.target as HTMLInputElement).value;
    this.valueChange.emit(v);
  }

  onBlur(ev: FocusEvent): void {
    const t = ev.target as HTMLInputElement | null;
    this.commit.emit(t?.value ?? this.value());
  }
}
