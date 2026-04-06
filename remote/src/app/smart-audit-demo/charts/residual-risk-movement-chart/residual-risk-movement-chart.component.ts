import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

interface Point {
  x: number;
  y: number;
}

@Component({
  selector: 'app-residual-risk-movement-chart',
  standalone: true,
  templateUrl: './residual-risk-movement-chart.component.html',
  styleUrl: './residual-risk-movement-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResidualRiskMovementChartComponent {
  /** Chart area in viewBox units */
  readonly vbW = 400;
  readonly vbH = 180;
  readonly padL = 36;
  readonly padR = 12;
  readonly padT = 12;
  readonly padB = 36;

  readonly xTickLabels = ['28 Feb', '31 Mar', '30 Apr', '31 May', '30 Jun'] as const;

  readonly inherentSeries: Point[] = [
    { x: 0, y: 3.2 },
    { x: 1, y: 2.4 },
    { x: 2, y: 3.8 },
    { x: 3, y: 2.1 },
    { x: 4, y: 3.5 },
  ];

  readonly residualSeries: Point[] = [
    { x: 0, y: 2.8 },
    { x: 1, y: 3.1 },
    { x: 2, y: 2.2 },
    { x: 3, y: 3.6 },
    { x: 4, y: 2.9 },
  ];

  readonly yMin = 0;
  readonly yMax = 5;

  /** X position for series index `i` (0..n-1). */
  xAt(i: number): number {
    const n = this.inherentSeries.length - 1;
    const w = this.vbW - this.padL - this.padR;
    return this.padL + (w * i) / Math.max(n, 1);
  }

  private yScale(v: number): number {
    const h = this.vbH - this.padT - this.padB;
    const t = (v - this.yMin) / (this.yMax - this.yMin);
    return this.vbH - this.padB - t * h;
  }

  readonly inherentPath = computed(() => this.linePath(this.inherentSeries));
  readonly residualPath = computed(() => this.linePath(this.residualSeries));

  private linePath(pts: Point[]): string {
    if (!pts.length) {
      return '';
    }
    const first = `M ${this.xAt(pts[0].x)} ${this.yScale(pts[0].y)}`;
    const rest = pts
      .slice(1)
      .map((p) => `L ${this.xAt(p.x)} ${this.yScale(p.y)}`)
      .join(' ');
    return `${first} ${rest}`;
  }

  /** Y-axis tick positions 0..5 */
  readonly yTicks = [0, 1, 2, 3, 4, 5];

  yTickSvgY(t: number): number {
    return this.yScale(t);
  }

  menuClick(): void {
    /* placeholder */
  }

  /** Brush window 0–1 along domain */
  readonly brushStart = signal(0.15);
  readonly brushEnd = signal(0.92);

  readonly brushX = computed(() => {
    const w = this.vbW - this.padL - this.padR;
    return {
      x: this.padL + w * this.brushStart(),
      width: w * (this.brushEnd() - this.brushStart()),
    };
  });
}
