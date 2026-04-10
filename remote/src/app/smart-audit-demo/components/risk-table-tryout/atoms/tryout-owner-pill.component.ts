import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-tryout-owner-pill',
  standalone: true,
  template: `
    <span class="owner">
      <span class="owner__avatar">{{ initials() }}</span>
      <span class="owner__name">{{ name() }}</span>
    </span>
  `,
  styles: [
    `
      .owner {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }

      .owner__avatar {
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #e5e7eb;
        color: #1f2937;
        font-size: 10px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
      }

      .owner__name {
        font-size: 12px;
        color: #111827;
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TryoutOwnerPillComponent {
  readonly name = input.required<string>();

  readonly initials = computed(() => {
    const parts = this.name().trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p.charAt(0).toUpperCase()).join('');
  });
}
