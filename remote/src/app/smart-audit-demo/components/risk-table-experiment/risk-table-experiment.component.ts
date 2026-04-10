import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RiskAxiVirtualDemoComponent } from './risk-axi-virtual-demo.component';

/** Flat rows for the experiment grid (keys align with `columns`). */
export interface RiskTableExperimentRow extends Record<string, unknown> {
  id: string;
  name: string;
  riskType: string;
  residual: string;
  inherent: string;
  owner: string;
}

function buildMockRows(count: number): RiskTableExperimentRow[] {
  const types = ['Operational', 'Financial', 'Strategic', 'Compliance'];
  const ratings = ['low', 'medium', 'high', 'critical'];
  const rows: RiskTableExperimentRow[] = new Array(count);
  for (let i = 0; i < count; i++) {
    rows[i] = {
      id: `R-${String(i + 1).padStart(5, '0')}`,
      name: `Risk ${i + 1}`,
      riskType: types[i % types.length],
      residual: ratings[i % ratings.length],
      inherent: ratings[(i + 1) % ratings.length],
      owner: `Owner ${(i % 48) + 1}`,
    };
  }
  return rows;
}

/**
 * Experiment tab: `axi-table`-style virtualization (see `RiskAxiVirtualDemoComponent`) —
 * windowed row indices + horizontal column culling, classic grid look, smooth scrolling
 * with large row counts.
 */
@Component({
  selector: 'app-risk-table-experiment',
  standalone: true,
  imports: [RiskAxiVirtualDemoComponent],
  templateUrl: './risk-table-experiment.component.html',
  styleUrl: './risk-table-experiment.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskTableExperimentComponent {
  readonly rowCount = 5000;
  readonly buffer = 8;
  readonly rowHeight = 40;
  readonly tableHeight = 'min(72vh, 640px)';

  readonly columns: {
    key: string;
    title: string;
    width: number;
    sticky?: boolean;
  }[] = [
    { key: 'id', title: 'ID', width: 132, sticky: true },
    { key: 'name', title: 'NAME', width: 220 },
    { key: 'riskType', title: 'RISK TYPE', width: 140 },
    { key: 'residual', title: 'RESIDUAL', width: 120 },
    { key: 'inherent', title: 'INHERENT', width: 120 },
    { key: 'owner', title: 'OWNER', width: 160 },
  ];

  readonly rows: Record<string, unknown>[] = buildMockRows(this.rowCount);
}
