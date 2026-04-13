import type { MainRowData, RiskTablePageConfig, RowData } from '../models/risk-table.models';
import { LEVEL3_SECTION_TEMPLATES, MAIN_TABLE_SCHEMA, NESTED_SECTION_TEMPLATES } from './risk-table.schema';

const SUB_VARIATION = ['Access control', 'Process gap', 'Vendor risk', 'Data integrity', 'Policy drift'] as const;
const SUB_OWNERS = ['u1', 'u2', 'u3', 'u4'] as const;

/** Follow-up actions rows for load testing (schema: FOLLOW_UP_ACTIONS_SCHEMA). */
export function generateFollowUpRows(count: number, subRiskRowId: string): RowData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${subRiskRowId}-fu-${i + 1}`,
    values: {
      action: `Follow-up ${i + 1} — ${SUB_VARIATION[i % SUB_VARIATION.length]}`,
      assignee: SUB_OWNERS[i % SUB_OWNERS.length],
      dueDate: `2026-${String((i % 12) + 1).padStart(2, '0')}-15`,
    },
  }));
}

/** Small L3 samples for sub-risk rows 2–3 (1-based display). */
function level3SmallSamples(r: RowData): RowData['nested'] {
  return {
    followUpActions: {
      schema: LEVEL3_SECTION_TEMPLATES[0].schema,
      rows: [
        {
          id: `${r.id}-fu-1`,
          values: {
            action: 'Confirm control mapping with owner',
            assignee: 'u1',
            dueDate: '2026-05-15',
          },
        },
        {
          id: `${r.id}-fu-2`,
          values: {
            action: 'Schedule follow-up review',
            assignee: 'u2',
            dueDate: '2026-06-01',
          },
        },
      ],
    },
    supportingNotes: {
      schema: LEVEL3_SECTION_TEMPLATES[1].schema,
      rows: [
        {
          id: `${r.id}-sn-1`,
          values: {
            summary: 'Screenshot of policy exception stored in shared drive.',
            owner: 'u3',
            recordedOn: '2026-03-10',
          },
        },
        {
          id: `${r.id}-sn-2`,
          values: {
            summary: 'Email thread with vendor acknowledged.',
            owner: 'u1',
            recordedOn: '2026-03-12',
          },
        },
      ],
    },
  };
}

/**
 * First sub-risk row: large Follow-up actions table; rows 2–3: small L3 demos; rest: no L3.
 */
function attachLevel3ToFirstMainSubRisks(rows: RowData[], followUpCount: number): RowData[] {
  return rows.map((r, idx) => {
    if (idx === 0) {
      return {
        ...r,
        nested: {
          followUpActions: {
            schema: LEVEL3_SECTION_TEMPLATES[0].schema,
            rows: generateFollowUpRows(followUpCount, r.id),
          },
          supportingNotes: {
            schema: LEVEL3_SECTION_TEMPLATES[1].schema,
            rows: [
              {
                id: `${r.id}-sn-1`,
                values: {
                  summary: 'Primary sub-risk: supporting note sample.',
                  owner: 'u3',
                  recordedOn: '2026-03-10',
                },
              },
              {
                id: `${r.id}-sn-2`,
                values: {
                  summary: 'Second note for the row with large follow-up list.',
                  owner: 'u1',
                  recordedOn: '2026-03-12',
                },
              },
            ],
          },
        },
      };
    }
    if (idx === 1 || idx === 2) {
      return { ...r, nested: level3SmallSamples(r) };
    }
    return r;
  });
}

let idSeq = 33700;
/** Default main grid size for embedded demo + API when `mainRows` is omitted. */
const MAIN_ROW_COUNT = 500;
/** First main row: Sub Risks inner table row count */
const FIRST_ROW_SUB_RISK_COUNT = 500;
/** Follow-up actions (L3) row count for the first sub-risk under the first main row */
const FIRST_SUB_RISK_FOLLOW_UP_COUNT = 500;

export type DemoEmbeddedRowCounts = {
  mainRows: number;
  innerRowsPerSection: number;
  level3RowsPerDetail: number;
};

/** Defaults for embedded mock regeneration (toolbar in smart-audit-demo). */
export const DEMO_EMBEDDED_ROW_COUNT_DEFAULTS: DemoEmbeddedRowCounts = {
  mainRows: MAIN_ROW_COUNT,
  innerRowsPerSection: FIRST_ROW_SUB_RISK_COUNT,
  level3RowsPerDetail: FIRST_SUB_RISK_FOLLOW_UP_COUNT,
};

const SUB_RISK_TYPES = ['operational', 'financial', 'compliance', 'technology'] as const;
const SUB_RATINGS = ['low', 'medium', 'high', 'critical'] as const;
const SUB_DEPTS = ['hr', 'finance', 'it', 'legal'] as const;

/** 10+ sample sub-risk rows for demo (schema-aligned). */
export function generateSubRiskRows(count: number, parentCode: string): RowData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${parentCode}-sr-${i + 1}`,
    values: {
      id: { code: `${parentCode}-S${String(i + 1).padStart(4, '0')}`, linkHref: '#' },
      name: `Sub risk ${i + 1} — ${SUB_VARIATION[i % SUB_VARIATION.length]}`,
      riskType: SUB_RISK_TYPES[i % SUB_RISK_TYPES.length],
      residual: SUB_RATINGS[i % SUB_RATINGS.length],
      inherent: SUB_RATINGS[(i + 1) % SUB_RATINGS.length],
      department: SUB_DEPTS[i % SUB_DEPTS.length],
      owner: SUB_OWNERS[i % SUB_OWNERS.length],
    },
  }));
}

export function generateControlRows(count: number, parentCode: string): RowData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${parentCode}-ctrl-${i + 1}`,
    values: {
      id: { code: `${parentCode}-C${String(i + 1).padStart(4, '0')}`, linkHref: '#' },
      name: `Control ${i + 1} — ${SUB_VARIATION[i % SUB_VARIATION.length]}`,
      riskType: SUB_RISK_TYPES[i % SUB_RISK_TYPES.length],
      residual: SUB_RATINGS[i % SUB_RATINGS.length],
      inherent: SUB_RATINGS[(i + 2) % SUB_RATINGS.length],
      department: SUB_DEPTS[i % SUB_DEPTS.length],
      owner: SUB_OWNERS[i % SUB_OWNERS.length],
    },
  }));
}

function nextRiskId(): string {
  idSeq += 1;
  return `RK-${idSeq}`;
}

function row(
  partial: Omit<MainRowData, 'id'> & { id?: string },
): MainRowData {
  return {
    id: partial.id ?? nextRiskId(),
    values: partial.values,
    nested: partial.nested,
  };
}

function riskCodeForIndex(i: number): string {
  return `RK-${33713 + i}`;
}

function mainRowName(i: number): string {
  return `Generated Risk ${i + 1} — ${SUB_VARIATION[i % SUB_VARIATION.length]}`;
}

function generateMainRows(count: number, counts: DemoEmbeddedRowCounts): MainRowData[] {
  const inner = Math.max(0, Math.floor(counts.innerRowsPerSection));
  const l3Detail = Math.max(0, Math.floor(counts.level3RowsPerDetail));
  const controlN = inner > 0 ? inner : 0;

  return Array.from({ length: count }, (_, i) => {
    const code = riskCodeForIndex(i);
    return row({
      values: {
        id: { code, linkHref: '#' },
        name: mainRowName(i),
        riskType: SUB_RISK_TYPES[i % SUB_RISK_TYPES.length],
        residual: SUB_RATINGS[i % SUB_RATINGS.length],
        inherent: SUB_RATINGS[(i + 1) % SUB_RATINGS.length],
        controlMaturity: ['Initial', 'Managed', 'Defined', 'Optimized'][i % 4],
        lastReview: `2026-${String((i % 12) + 1).padStart(2, '0')}-15`,
        department: SUB_DEPTS[i % SUB_DEPTS.length],
        owner: SUB_OWNERS[i % SUB_OWNERS.length],
      },
      nested:
        i === 0
          ? {
              subRisks: {
                schema: NESTED_SECTION_TEMPLATES[0].schema,
                rows: attachLevel3ToFirstMainSubRisks(
                  generateSubRiskRows(inner, code),
                  l3Detail,
                ),
              },
              controls: {
                schema: NESTED_SECTION_TEMPLATES[1].schema,
                rows: generateControlRows(controlN, code),
              },
              mitigationPlan: {
                schema: NESTED_SECTION_TEMPLATES[2].schema,
                rows: [
                  {
                    id: `${code}-mit-1`,
                    values: {
                      id: { code: `MP-${code}-01`, linkHref: '#' },
                      name: 'Mitigation sample row',
                      dueDate: '2026-06-30',
                      owner: 'u1',
                    },
                  },
                ],
              },
              cause: {
                schema: NESTED_SECTION_TEMPLATES[3].schema,
                rows: [
                  {
                    id: `${code}-cause-1`,
                    values: {
                      id: 'C1',
                      description: 'Synthetic root cause for load testing',
                      owner: 'u2',
                    },
                  },
                ],
              },
            }
          : {
              subRisks: {
                schema: NESTED_SECTION_TEMPLATES[0].schema,
                rows: generateSubRiskRows(12, code),
              },
            },
    });
  });
}

/** Builds a full page config (same shape as GET /api/risk-table/page). */
export function buildRiskTablePageConfig(
  mainRowCount: number,
  rowCounts?: Partial<Pick<DemoEmbeddedRowCounts, 'innerRowsPerSection' | 'level3RowsPerDetail'>>,
): RiskTablePageConfig {
  const count = Math.max(1, Math.floor(mainRowCount));
  const embedded: DemoEmbeddedRowCounts = {
    mainRows: count,
    innerRowsPerSection: rowCounts?.innerRowsPerSection ?? FIRST_ROW_SUB_RISK_COUNT,
    level3RowsPerDetail: rowCounts?.level3RowsPerDetail ?? FIRST_SUB_RISK_FOLLOW_UP_COUNT,
  };
  return {
    tabs: [
      { id: 'all', label: 'All Risks', count: count },
      { id: 'draft', label: 'Draft', count: Math.min(4, count) },
    ],
    activeTabId: 'all',
    viewOptions: [{ id: 'default', label: 'Default' }],
    activeViewId: 'default',
    mainSchema: MAIN_TABLE_SCHEMA,
    nestedSectionTemplates: NESTED_SECTION_TEMPLATES,
    mainRows: generateMainRows(count, embedded),
  };
}

/** Simulated GET /api/risk-table/page response (local default when no API base URL). */
export const DEMO_RISK_TABLE_PAGE: RiskTablePageConfig = buildRiskTablePageConfig(MAIN_ROW_COUNT);

export function createEmptyMainRow(): MainRowData {
  return row({
    values: {
      id: { code: nextRiskId(), linkHref: '#' },
      name: '',
      riskType: 'operational',
      residual: 'low',
      inherent: 'low',
      controlMaturity: 'Initial',
      lastReview: '2026-01-15',
      department: 'hr',
      owner: 'u1',
    },
  });
}
