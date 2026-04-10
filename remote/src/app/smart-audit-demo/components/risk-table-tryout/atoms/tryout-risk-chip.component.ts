import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-tryout-risk-chip',
  standalone: true,
  template: `<span class="chip" [class]="'chip chip--' + tone()">{{ label() }}</span>`,
  styles: [
    `
      .chip {
        display: inline-flex;
        align-items: center;
        padding: 2px 8px;
        border-radius: 9999px;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.4;
        white-space: nowrap;
      }

      .chip--operational {
        color: #004a99;
        background: #d6ecff;
      }

      .chip--financial {
        color: #4e0e8f;
        background: #efe1ff;
      }

      .chip--compliance {
        color: #9d0e58;
        background: #ffd9ec;
      }

      .chip--critical {
        color: #8d1a1a;
        background: #ffd8d8;
      }

      .chip--high {
        color: #8a3e00;
        background: #ffe1c6;
      }

      .chip--medium {
        color: #7a5a00;
        background: #fff4bd;
      }

      .chip--low {
        color: #0b6b43;
        background: #d8f7e8;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TryoutRiskChipComponent {
  readonly label = input.required<string>();
  readonly tone = input<
    'operational' | 'financial' | 'compliance' | 'critical' | 'high' | 'medium' | 'low'
  >('low');
}
