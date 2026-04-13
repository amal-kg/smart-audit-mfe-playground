export type GridColumnType = 'text' | 'number' | 'date' | 'enum' | 'boolean';

/** Visual / semantic cell rendering (Classic / Figma risk register). */
export type CellRenderKind =
  | 'text'
  | 'idLink'
  | 'name'
  | 'riskType'
  | 'rating'
  | 'deptPill'
  | 'owner'
  | 'date'
  | 'boolean';

export interface ColumnDef {
  id: string;
  header: string;
  width: number;
  type: GridColumnType;
  /** How to paint the cell in read mode (chips, link, etc.). */
  renderKind?: CellRenderKind;
  editable?: boolean;
  enumOptions?: string[];
  readable?: boolean;
  field?: string;
}
