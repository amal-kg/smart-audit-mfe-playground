import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

export type RatingChartMode = 'inherent' | 'residual';

export interface RiskRatingSlice {
  id: string;
  label: string;
  color: string;
  /** Share of donut 0–1 */
  fraction: number;
}

@Component({
  selector: 'app-risk-rating-chart',
  standalone: true,
  templateUrl: './risk-rating-chart.component.html',
  styleUrl: './risk-rating-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskRatingChartComponent {
  readonly mode = signal<RatingChartMode>('residual');

  /** Dummy slices — swap per mode to mimic API (library-ready inputs later). */
  private readonly inherentSlices: RiskRatingSlice[] = [
    { id: 'low', label: 'Low', color: '#22c55e', fraction: 0.18 },
    { id: 'med', label: 'Medium', color: '#eab308', fraction: 0.28 },
    { id: 'high', label: 'High', color: '#f97316', fraction: 0.22 },
    { id: 'crit', label: 'Critical', color: '#ef4444', fraction: 0.22 },
    { id: 'nc', label: 'Not Classified', color: '#9ca3af', fraction: 0.1 },
  ];

  private readonly residualSlices: RiskRatingSlice[] = [
    { id: 'low', label: 'Low', color: '#22c55e', fraction: 0.2 },
    { id: 'med', label: 'Medium', color: '#eab308', fraction: 0.25 },
    { id: 'high', label: 'High', color: '#f97316', fraction: 0.25 },
    { id: 'crit', label: 'Critical', color: '#ef4444', fraction: 0.22 },
    { id: 'nc', label: 'Not Classified', color: '#9ca3af', fraction: 0.08 },
  ];

  readonly slices = computed(() =>
    this.mode() === 'inherent' ? this.inherentSlices : this.residualSlices,
  );

  readonly totalDisplay = computed(() => {
    const t = this.slices().reduce((s, x) => s + x.fraction, 0);
    return Math.round(12 * (t || 1));
  });

  readonly conicGradient = computed(() => {
    let acc = 0;
    const parts: string[] = [];
    for (const sl of this.slices()) {
      const start = acc * 100;
      acc += sl.fraction;
      const end = acc * 100;
      parts.push(`${sl.color} ${start}% ${end}%`);
    }
    return `conic-gradient(from -90deg, ${parts.join(', ')})`;
  });

  setMode(m: RatingChartMode): void {
    this.mode.set(m);
  }

  menuClick(): void {
    /* placeholder for future menu */
  }
}
