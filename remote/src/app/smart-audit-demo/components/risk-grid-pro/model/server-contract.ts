import type { ColumnDef } from './column-def';

/** Window request for server-backed virtual data (future wire-up). */
export interface GridWindowRequest {
  sortModel: { colId: string; dir: 'asc' | 'desc' }[];
  filterModel: Record<string, unknown>;
  firstRow: number;
  lastRow: number;
}

export interface GridWindowResponse {
  rows: Record<string, unknown>[];
  rowCount: number;
}

/**
 * Optional contract for server-side sort/filter/pagination.
 * GridPro runs in client mode when this is not used.
 */
export interface GridServerContract {
  readonly columns: ColumnDef[];
  loadWindow(req: GridWindowRequest): Promise<GridWindowResponse>;
}
