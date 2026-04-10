import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { TableSchema } from '../../models/risk-table.models';

/**
 * Syncfusion-style grid body skeleton: white rows, light gray pill placeholders per column.
 * Shared by {@link DynamicRiskTableComponent} and {@link DynamicRiskTableTanstackComponent}.
 */
@Component({
  selector: 'app-risk-grid-skeleton-body',
  standalone: true,
  templateUrl: './risk-grid-skeleton-body.component.html',
  styleUrl: './risk-grid-skeleton-body.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskGridSkeletonBodyComponent {
  /** Same CSS grid track list as the real table (`gridTemplateColumns()`). */
  readonly gridTemplateColumns = input.required<string>();
  readonly schema = input.required<TableSchema>();
  /** Number of fake body rows (e.g. 10–14). */
  readonly rowCount = input(12);
  readonly rowHeightPx = input(44);
  /** Lead columns: select + drag + expand (matches risk grid). */
  readonly showLeadColumns = input(true);

  rowIndexes(): number[] {
    const n = Math.max(0, Math.floor(this.rowCount()));
    return Array.from({ length: n }, (_, i) => i);
  }

  translateY(i: number): number {
    return i * this.rowHeightPx();
  }

  totalHeightPx(): number {
    return this.rowIndexes().length * this.rowHeightPx();
  }
}
