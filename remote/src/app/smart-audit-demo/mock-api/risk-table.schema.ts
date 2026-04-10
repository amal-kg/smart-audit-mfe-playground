import type { Level3SectionTemplate, NestedSectionTemplate, TableSchema } from '../models/risk-table.models';

/** Shared column set for main grid and nested sub-tables (demo). */
export const MAIN_TABLE_SCHEMA: TableSchema = {
  id: 'main-risks',
  columns: [
    { id: 'id', label: 'ID', cellType: 'idLink', editable: false, width: '140px', minWidth: '120px' },
    { id: 'name', label: 'NAME', cellType: 'text', editable: true, minWidth: '200px', placeholder: 'Risk name' },
    { id: 'riskType', label: 'RISK TYPE', cellType: 'label', editable: true, optionsKey: 'riskTypes', width: '130px' },
    {
      id: 'residual',
      label: 'RESIDUAL RISK RATING',
      cellType: 'status',
      editable: true,
      optionsKey: 'residualRatings',
      minWidth: '160px',
    },
    {
      id: 'inherent',
      label: 'INHERENT RISK RATING',
      cellType: 'status',
      editable: true,
      optionsKey: 'inherentRatings',
      minWidth: '160px',
    },
    {
      id: 'controlMaturity',
      label: 'CONTROL MATURITY',
      cellType: 'text',
      editable: true,
      minWidth: '180px',
      placeholder: 'Control maturity',
    },
    {
      id: 'lastReview',
      label: 'LAST REVIEW DATE',
      cellType: 'date',
      editable: true,
      width: '150px',
    },
    { id: 'department', label: 'DEPARTMENT', cellType: 'select', editable: true, optionsKey: 'departments', width: '150px' },
    { id: 'owner', label: 'RISK MANAGER', cellType: 'user', editable: true, optionsKey: 'users', minWidth: '160px' },
  ],
};

/** Main columns minus DEPARTMENT (not shown in sub-risk / control nested tables). */
const MAIN_COLUMNS_WITHOUT_DEPARTMENT = MAIN_TABLE_SCHEMA.columns.filter(
  (c) => c.id !== 'department' && c.id !== 'controlMaturity' && c.id !== 'lastReview',
);

/** Sub-risk table uses RISK OWNER column label per Figma variant */
export const SUB_RISK_SCHEMA: TableSchema = {
  id: 'sub-risks',
  columns: MAIN_COLUMNS_WITHOUT_DEPARTMENT.map((c) =>
    c.id === 'owner' ? { ...c, label: 'RISK OWNER' } : { ...c },
  ),
};

export const CONTROL_SCHEMA: TableSchema = {
  id: 'controls',
  columns: MAIN_COLUMNS_WITHOUT_DEPARTMENT.map((c) =>
    c.id === 'name' ? { ...c, label: 'CONTROL NAME', placeholder: 'Control' } : { ...c },
  ),
};

export const MITIGATION_SCHEMA: TableSchema = {
  id: 'mitigation',
  columns: [
    { id: 'id', label: 'ID', cellType: 'idLink', editable: false, width: '120px' },
    { id: 'name', label: 'MITIGATION', cellType: 'text', editable: true, minWidth: '220px' },
    { id: 'dueDate', label: 'DUE DATE', cellType: 'date', editable: true, width: '140px' },
    { id: 'owner', label: 'OWNER', cellType: 'user', editable: true, optionsKey: 'users', minWidth: '160px' },
  ],
};

export const CAUSE_SCHEMA: TableSchema = {
  id: 'cause',
  columns: [
    { id: 'id', label: 'ID', cellType: 'text', editable: true, width: '100px' },
    { id: 'description', label: 'CAUSE', cellType: 'text', editable: true, minWidth: '280px' },
    { id: 'owner', label: 'OWNER', cellType: 'user', editable: true, optionsKey: 'users', minWidth: '160px' },
  ],
};

export const NESTED_SECTION_TEMPLATES: NestedSectionTemplate[] = [
  {
    id: 'subRisks',
    title: 'Sub Risks',
    accent: 'red',
    addRowLabel: '+ Add Sub Risk',
    schema: SUB_RISK_SCHEMA,
  },
  {
    id: 'controls',
    title: 'Controls',
    accent: 'green',
    addRowLabel: '+ Add Control',
    schema: CONTROL_SCHEMA,
  },
  {
    id: 'mitigationPlan',
    title: 'Mitigation Plan',
    accent: 'amber',
    addRowLabel: '+ Add Mitigation',
    schema: MITIGATION_SCHEMA,
  },
  {
    id: 'cause',
    title: 'Cause',
    accent: 'slate',
    addRowLabel: '+ Add Cause',
    schema: CAUSE_SCHEMA,
  },
];

/** Compact third-level panels (demo): not the same titles as second-level Sub risks / Controls / etc. */
export const FOLLOW_UP_ACTIONS_SCHEMA: TableSchema = {
  id: 'follow-up-actions',
  columns: [
    { id: 'action', label: 'ACTION', cellType: 'text', editable: true, minWidth: '220px', placeholder: 'What to do next' },
    { id: 'assignee', label: 'ASSIGNEE', cellType: 'user', editable: true, optionsKey: 'users', minWidth: '140px' },
    { id: 'dueDate', label: 'DUE', cellType: 'date', editable: true, width: '130px' },
  ],
};

export const SUPPORTING_NOTES_SCHEMA: TableSchema = {
  id: 'supporting-notes',
  columns: [
    { id: 'summary', label: 'NOTE', cellType: 'text', editable: true, minWidth: '240px', placeholder: 'Observation or reference' },
    { id: 'owner', label: 'BY', cellType: 'user', editable: true, optionsKey: 'users', minWidth: '140px' },
    { id: 'recordedOn', label: 'DATE', cellType: 'date', editable: true, width: '130px' },
  ],
};

export const LEVEL3_SECTION_TEMPLATES: Level3SectionTemplate[] = [
  {
    id: 'followUpActions',
    title: 'Follow-up actions',
    accent: 'amber',
    addRowLabel: '+ Add action',
    schema: FOLLOW_UP_ACTIONS_SCHEMA,
  },
  {
    id: 'supportingNotes',
    title: 'Supporting notes',
    accent: 'slate',
    addRowLabel: '+ Add note',
    schema: SUPPORTING_NOTES_SCHEMA,
  },
];
