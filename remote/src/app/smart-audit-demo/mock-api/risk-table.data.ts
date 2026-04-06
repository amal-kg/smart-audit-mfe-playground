import type { MainRowData, RiskTablePageConfig, RowData } from '../models/risk-table.models';
import { MAIN_TABLE_SCHEMA, NESTED_SECTION_TEMPLATES } from './risk-table.schema';

let idSeq = 33700;
const MAIN_ROW_COUNT = 100;
/** First main row: Sub Risks section row count */
const FIRST_ROW_SUB_RISK_COUNT = 10;
const LARGE_CONTROL_COUNT = 2000;

const SUB_VARIATION = ['Access control', 'Process gap', 'Vendor risk', 'Data integrity', 'Policy drift'] as const;
const SUB_RISK_TYPES = ['operational', 'financial', 'compliance', 'technology'] as const;
const SUB_RATINGS = ['low', 'medium', 'high', 'critical'] as const;
const SUB_DEPTS = ['hr', 'finance', 'it', 'legal'] as const;
const SUB_OWNERS = ['u1', 'u2', 'u3', 'u4'] as const;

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

function generateMainRows(count: number): MainRowData[] {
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
                rows: generateSubRiskRows(FIRST_ROW_SUB_RISK_COUNT, code),
              },
              controls: {
                schema: NESTED_SECTION_TEMPLATES[1].schema,
                rows: generateControlRows(LARGE_CONTROL_COUNT, code),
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

/** Simulated GET /api/risk-table/page response */
export const DEMO_RISK_TABLE_PAGE: RiskTablePageConfig = {
  tabs: [
    { id: 'all', label: 'All Risks', count: MAIN_ROW_COUNT },
    { id: 'draft', label: 'Draft', count: 4 },
  ],
  activeTabId: 'all',
  viewOptions: [{ id: 'default', label: 'Default' }],
  activeViewId: 'default',
  mainSchema: MAIN_TABLE_SCHEMA,
  nestedSectionTemplates: NESTED_SECTION_TEMPLATES,
  mainRows: generateMainRows(MAIN_ROW_COUNT),
};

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
