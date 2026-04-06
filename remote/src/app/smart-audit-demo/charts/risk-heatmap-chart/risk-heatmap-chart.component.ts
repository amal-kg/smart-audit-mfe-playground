import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

export type HeatmapMode = 'inherent' | 'residual';

export interface HeatmapCell {
  value: number;
  /** CSS background */
  tone: string;
}

@Component({
  selector: 'app-risk-heatmap-chart',
  standalone: true,
  templateUrl: './risk-heatmap-chart.component.html',
  styleUrl: './risk-heatmap-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskHeatmapChartComponent {
  readonly mode = signal<HeatmapMode>('residual');

  readonly xLabels = ['Low', 'Medium', 'High', 'Critical'] as const;
  readonly yLabels = ['Certain', 'Likely', 'Possible', 'Rare'] as const;

  /** Rows top → bottom = Certain … Rare (matches screenshot). */
  private readonly inherentMatrix: HeatmapCell[][] = [
    [
      { value: 120, tone: '#fecaca' },
      { value: 280, tone: '#fecaca' },
      { value: 110, tone: '#fecaca' },
      { value: 260, tone: '#fecaca' },
    ],
    [
      { value: 95, tone: '#fed7aa' },
      { value: 88, tone: '#fed7aa' },
      { value: 82, tone: '#fed7aa' },
      { value: 78, tone: '#fed7aa' },
    ],
    [
      { value: 70, tone: '#fef08a' },
      { value: 75, tone: '#fef08a' },
      { value: 72, tone: '#fef08a' },
      { value: 80, tone: '#fef08a' },
    ],
    [
      { value: 60, tone: '#bbf7d0' },
      { value: 65, tone: '#bbf7d0' },
      { value: 45, tone: '#bbf7d0' },
      { value: 70, tone: '#bbf7d0' },
    ],
  ];

  private readonly residualMatrix: HeatmapCell[][] = [
    [
      { value: 157, tone: '#fecaca' },
      { value: 300, tone: '#fecaca' },
      { value: 130, tone: '#fecaca' },
      { value: 300, tone: '#fecaca' },
    ],
    [
      { value: 100, tone: '#fed7aa' },
      { value: 95, tone: '#fed7aa' },
      { value: 90, tone: '#fed7aa' },
      { value: 85, tone: '#fed7aa' },
    ],
    [
      { value: 78, tone: '#fef08a' },
      { value: 82, tone: '#fef08a' },
      { value: 75, tone: '#fef08a' },
      { value: 84, tone: '#fef08a' },
    ],
    [
      { value: 68, tone: '#bbf7d0' },
      { value: 72, tone: '#bbf7d0' },
      { value: 48, tone: '#bbf7d0' },
      { value: 74, tone: '#bbf7d0' },
    ],
  ];

  readonly matrix = computed(() =>
    this.mode() === 'inherent' ? this.inherentMatrix : this.residualMatrix,
  );

  setMode(m: HeatmapMode): void {
    this.mode.set(m);
  }

  menuClick(): void {
    /* placeholder */
  }
}
