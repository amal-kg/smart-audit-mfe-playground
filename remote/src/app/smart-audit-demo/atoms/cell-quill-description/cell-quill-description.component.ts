import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import Quill from 'quill';

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function isEffectivelyEmpty(html: string): boolean {
  return stripHtml(html).length === 0;
}

@Component({
  selector: 'app-cell-quill-description',
  standalone: true,
  templateUrl: './cell-quill-description.component.html',
  styleUrl: './cell-quill-description.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellQuillDescriptionComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly value = input<string>('');
  readonly editing = input(false);
  readonly placeholder = input('Add description…');

  readonly valueChange = output<string>();
  readonly commit = output<string>();

  readonly previewRef = viewChild<ElementRef<HTMLElement>>('preview');
  readonly quillMountRef = viewChild<ElementRef<HTMLElement>>('quillMount');

  /** Collapsed preview shows max 2 lines; expanded shows full HTML. */
  readonly previewExpanded = signal(false);
  /** True when clamped content overflows vertically (needs read more). */
  readonly overflowsWhenClamped = signal(false);

  private quill: Quill | null = null;
  private blurCleanup: (() => void) | null = null;

  readonly hasTextContent = computed(() => !isEffectivelyEmpty(this.value() ?? ''));

  readonly safeHtml = computed((): SafeHtml | null => {
    const raw = this.value() ?? '';
    if (isEffectivelyEmpty(raw)) return null;
    return this.sanitizer.bypassSecurityTrustHtml(raw);
  });

  constructor() {
    effect(() => {
      this.value();
      untracked(() => this.previewExpanded.set(false));
    });

    effect(() => {
      const v = this.value();
      const ed = this.editing();
      const exp = this.previewExpanded();
      if (ed || !this.hasTextContent()) {
        untracked(() => this.overflowsWhenClamped.set(false));
        return;
      }
      queueMicrotask(() => this.measureOverflow(v, exp));
    });

    effect(() => {
      if (!this.editing()) {
        this.teardownQuill();
        return;
      }
      afterNextRender(
        () => {
          this.setupQuill();
        },
        { injector: this.injector },
      );
    });

    this.destroyRef.onDestroy(() => this.teardownQuill());
  }

  private measureOverflow(_value: string, expanded: boolean): void {
    const el = this.previewRef()?.nativeElement;
    if (!el) return;
    el.classList.toggle('cell-quill-preview--clamped', !expanded);
    requestAnimationFrame(() => {
      if (expanded) return;
      untracked(() => this.overflowsWhenClamped.set(el.scrollHeight > el.clientHeight + 1));
    });
  }

  onReadMore(ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.previewExpanded.set(true);
  }

  onReadLess(ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.previewExpanded.set(false);
  }

  private setupQuill(): void {
    if (this.quill) return;
    const host = this.quillMountRef()?.nativeElement;
    if (!host) return;

    this.quill = new Quill(host, {
      theme: 'snow',
      modules: {
        toolbar: [
          ['bold', 'italic', 'underline'],
          [{ list: 'ordered' }, { list: 'bullet' }],
          ['link'],
        ],
      },
      placeholder: this.placeholder(),
    });

    const html = this.value() ?? '';
    if (html && !isEffectivelyEmpty(html)) {
      this.quill.root.innerHTML = html;
    }

    this.quill.on('text-change', () => {
      const out = this.quill?.root.innerHTML ?? '';
      this.valueChange.emit(out);
    });

    const root = this.quill.root;
    const onBlur = (): void => {
      const out = this.normalizeHtml(this.quill?.root.innerHTML ?? '');
      this.commit.emit(out);
    };
    root.addEventListener('blur', onBlur);
    this.blurCleanup = () => root.removeEventListener('blur', onBlur);

    queueMicrotask(() => {
      this.quill?.focus();
    });
  }

  private teardownQuill(): void {
    this.blurCleanup?.();
    this.blurCleanup = null;
    this.quill = null;
  }

  private normalizeHtml(html: string): string {
    return isEffectivelyEmpty(html) ? '' : html;
  }
}
