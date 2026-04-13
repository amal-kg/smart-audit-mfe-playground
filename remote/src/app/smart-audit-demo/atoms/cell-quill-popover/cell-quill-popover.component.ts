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
import { Overlay, OverlayModule } from '@angular/cdk/overlay';
import type { ConnectedPosition } from '@angular/cdk/overlay';

import Quill from 'quill';

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function isEffectivelyEmpty(html: string): boolean {
  return stripHtml(html).length === 0;
}

@Component({
  selector: 'app-cell-quill-popover',
  standalone: true,
  imports: [OverlayModule],
  templateUrl: './cell-quill-popover.component.html',
  styleUrl: './cell-quill-popover.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CellQuillPopoverComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly overlay = inject(Overlay);

  readonly value = input<string>('');
  readonly placeholder = input('Add description…');
  readonly title = input('Write a description');
  readonly badge = input<string>('');

  readonly commit = output<string>();

  readonly quillMountRef = viewChild<ElementRef<HTMLElement>>('quillMount');

  readonly panelOpen = signal(false);
  readonly draftHtml = signal('');

  readonly overlayPositions: ConnectedPosition[] = [
    {
      originX: 'start',
      originY: 'bottom',
      overlayX: 'start',
      overlayY: 'top',
      offsetY: 6,
    },
    {
      originX: 'end',
      originY: 'bottom',
      overlayX: 'end',
      overlayY: 'top',
      offsetY: 6,
    },
    {
      originX: 'start',
      originY: 'top',
      overlayX: 'start',
      overlayY: 'bottom',
      offsetY: -6,
    },
  ];

  /** Close when scroll containers move (virtual table). */
  readonly scrollStrategy = this.overlay.scrollStrategies.close();

  readonly previewText = computed(() => {
    const t = stripHtml(this.value() ?? '');
    return t.length > 0 ? t : this.placeholder();
  });

  private quill: Quill | null = null;

  constructor() {
    effect(() => {
      if (!this.panelOpen()) {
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

  open(ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    const html = this.value() ?? '';
    untracked(() => this.draftHtml.set(isEffectivelyEmpty(html) ? '' : html));
    this.panelOpen.set(true);
  }

  close(): void {
    this.panelOpen.set(false);
    this.teardownQuill();
  }

  onBackdropClick(): void {
    this.close();
  }

  onCancel(ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    this.close();
  }

  onUpdate(ev: MouseEvent): void {
    ev.preventDefault();
    ev.stopPropagation();
    const html = this.normalizeHtml(this.quill?.root.innerHTML ?? this.draftHtml());
    this.commit.emit(html);
    this.close();
  }

  private setupQuill(): void {
    if (this.quill) return;
    const host = this.quillMountRef()?.nativeElement;
    if (!host) return;

    this.quill = new Quill(host, {
      theme: 'snow',
      modules: {
        toolbar: [
          ['bold', 'italic', 'underline', 'strike'],
          [{ list: 'ordered' }, { list: 'bullet' }],
          [{ indent: '-1' }, { indent: '+1' }],
          ['link'],
          ['clean'],
        ],
      },
      placeholder: this.placeholder(),
    });

    const html = this.draftHtml();
    if (html && !isEffectivelyEmpty(html)) {
      this.quill.root.innerHTML = html;
    }

    this.quill.on('text-change', () => {
      this.draftHtml.set(this.quill?.root.innerHTML ?? '');
    });

    queueMicrotask(() => this.quill?.focus());
  }

  private teardownQuill(): void {
    this.quill = null;
    const host = this.quillMountRef()?.nativeElement;
    if (host) host.innerHTML = '';
  }

  private normalizeHtml(html: string): string {
    return isEffectivelyEmpty(html) ? '' : html;
  }
}
