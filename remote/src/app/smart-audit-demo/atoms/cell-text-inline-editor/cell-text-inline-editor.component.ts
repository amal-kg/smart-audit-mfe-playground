import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-cell-text-inline-editor',
  standalone: true,
  templateUrl: './cell-text-inline-editor.component.html',
  styleUrl: './cell-text-inline-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellTextInlineEditorComponent {
  readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('editorInput');
  readonly value = input<string>('');
  readonly editing = input(false);
  readonly placeholder = input('');
  readonly disabled = input(false);

  readonly valueChange = output<string>();
  readonly commit = output<string>();

  constructor() {
    effect(() => {
      if (!this.editing()) return;
      queueMicrotask(() => {
        const el = this.inputRef()?.nativeElement;
        if (!el) return;
        el.focus();
        const end = el.value.length;
        el.setSelectionRange(end, end);
      });
    });
  }

  onInput(ev: Event): void {
    const v = (ev.target as HTMLInputElement).value;
    this.valueChange.emit(v);
  }

  onBlur(ev: FocusEvent): void {
    const t = ev.target as HTMLInputElement | null;
    // Prefer DOM value: parent [value] binding can lag one tick behind the last (input) event (OnPush).
    this.commit.emit(t?.value ?? this.value());
  }

  onKeydown(ev: KeyboardEvent): void {
    if (ev.key === 'Enter') {
      (ev.target as HTMLInputElement).blur();
    }
    if (ev.key === 'Escape') {
      const t = ev.target as HTMLInputElement;
      this.commit.emit(t?.value ?? this.value());
    }
  }
}
