/**
 * Schema-driven table contracts for Smart Audit risk tables.
 * Designed for later alignment with backend API and Stencil library migration.
 */

export type CellType =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'label'
  | 'status'
  | 'user'
  | 'idLink'
  | 'readonly';

export interface ColumnSchema {
  /** Stable column id; maps to row `values` keys */
  id: string;
  label: string;
  cellType: CellType;
  editable?: boolean;
  width?: string;
  minWidth?: string;
  /** Key into options pool (riskTypes, ratings, departments, etc.) */
  optionsKey?: string;
  placeholder?: string;
}

export interface TableSchema {
  id: string;
  columns: ColumnSchema[];
}

export type NestedSectionId = 'subRisks' | 'controls' | 'mitigationPlan' | 'cause';

/**
 * Third-level nested tables only (under a row in the second-level grid).
 * Distinct from {@link NestedSectionId} so the demo can show two compact panels with unique titles.
 */
export type Level3SectionId = 'followUpActions' | 'supportingNotes';

/** Section key for any nested table panel (second or third level). */
export type AnyNestedSectionId = NestedSectionId | Level3SectionId;

/** Main table group-by targets (column ids). */
export type MainGroupByColumnId = 'riskType' | 'residual' | 'inherent';

export interface NestedSectionTemplate {
  id: NestedSectionId;
  title: string;
  /** CSS token name for left accent bar */
  accent: 'red' | 'green' | 'amber' | 'slate';
  addRowLabel: string;
  schema: TableSchema;
}

/** Metadata for third-level nested tables (unique titles vs. second-level sections). */
export interface Level3SectionTemplate {
  id: Level3SectionId;
  title: string;
  accent: 'red' | 'green' | 'amber' | 'slate';
  addRowLabel: string;
  schema: TableSchema;
}

/** Row values keyed by column id */
export interface RowData {
  id: string;
  values: Record<string, unknown>;
  /**
   * Nested tables under this row (same shape as main rows).
   * Level 2 uses {@link NestedSectionId}; level 3 uses {@link Level3SectionId}.
   */
  nested?: Partial<Record<NestedSectionId | Level3SectionId, NestedSectionData>>;
}

export interface NestedSectionData {
  schema: TableSchema;
  rows: RowData[];
}

/** Main grid row — same as `RowData`; kept as a named alias for readability. */
export type MainRowData = RowData;

/** Stable key for level-3 UI state: which level-2 row is expanded under a main row section. */
export function level3ParentKey(
  mainRowId: string,
  level2SectionId: NestedSectionId,
  nestedRowId: string,
): string {
  return `${mainRowId}:${level2SectionId}:${nestedRowId}`;
}

export interface TabDefinition {
  id: string;
  label: string;
  count: number;
}

export interface ToolbarViewOption {
  id: string;
  label: string;
}

export interface RiskTablePageConfig {
  tabs: TabDefinition[];
  activeTabId: string;
  viewOptions: ToolbarViewOption[];
  activeViewId: string;
  mainSchema: TableSchema;
  mainRows: MainRowData[];
  nestedSectionTemplates: NestedSectionTemplate[];
}

/** Options pool item for selects / labels */
export interface OptionItem {
  value: string;
  label: string;
  tone?: LabelTone;
}

export type LabelTone = 'blue' | 'purple' | 'pink' | 'lavender' | 'slate';

export interface UserOption {
  id: string;
  name: string;
  avatarUrl?: string;
}

export type StatusRating = 'low' | 'medium' | 'high' | 'critical';

export interface OptionsPool {
  riskTypes: OptionItem[];
  residualRatings: OptionItem[];
  inherentRatings: OptionItem[];
  departments: OptionItem[];
  users: UserOption[];
}
