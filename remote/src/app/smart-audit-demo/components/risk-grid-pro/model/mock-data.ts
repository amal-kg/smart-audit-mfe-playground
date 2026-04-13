import type { ColumnDef } from './column-def';
import type { RatingTone, RiskTone } from './formatters';
import { RowStore } from './row-store';

const DEPTS = ['Finance', 'Human Resource', 'IT Security', 'Operations', 'Compliance'];
const STATUSES = ['Open', 'Draft', 'Done', 'Mitigated'];
const OWNERS = [
  'Daniel Kim',
  'Cameron Hall',
  'Jerome White',
  'Marvin Lee',
  'Jennifer Gray',
  'Brooke Hart',
  'Albert Ross',
  'Jane Cooper',
];
const RISK_TYPES: RiskTone[] = ['operational', 'financial', 'compliance'];
const RATINGS: RatingTone[] = ['low', 'medium', 'high', 'critical'];

const SAMPLE_NAMES = [
  'Failure to meet financial targets',
  'Lack of user access provisioning',
  'Inadequate disaster recovery testing',
  'Third-party vendor concentration',
  'Regulatory reporting gaps',
  'Cyber incident response delays',
  'Data residency non-compliance',
  'Manual process control weaknesses',
];

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length]!;
}

function mockValue(row: number, col: ColumnDef): unknown {
  const seed = row * 31 + col.id.length * 17;
  switch (col.id) {
    case 'id':
      return `RK-${33000 + row}`;
    case 'name':
      return `${pick(SAMPLE_NAMES, seed)} (${row + 1})`;
    case 'riskType':
      return pick(RISK_TYPES, seed);
    case 'residual':
    case 'inherent':
      return pick(RATINGS, seed + (col.id === 'inherent' ? 3 : 0));
    case 'department':
      return pick(DEPTS, seed + 1);
    case 'owner':
      return pick(OWNERS, seed + 2);
    case 'dueDate': {
      const m = (row % 12) + 1;
      const d = (row % 27) + 1;
      return `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    case 'status':
      return pick(STATUSES, seed);
    default:
      if (col.type === 'number') return (seed % 9000) + 100;
      if (col.type === 'boolean') return row % 4 !== 0;
      return `cell-${row}-${col.id}`;
  }
}

/** Columns aligned with Classic / Figma “All Risks” register. */
export function buildMockColumns(): ColumnDef[] {
  return [
    { id: 'id', header: 'ID', width: 128, type: 'text', renderKind: 'idLink', editable: true },
    { id: 'name', header: 'NAME', width: 280, type: 'text', renderKind: 'name', editable: true },
    { id: 'riskType', header: 'RISK TYPE', width: 128, type: 'enum', renderKind: 'riskType', editable: true, enumOptions: [...RISK_TYPES] },
    { id: 'residual', header: 'RESIDUAL', width: 112, type: 'enum', renderKind: 'rating', editable: true, enumOptions: [...RATINGS] },
    { id: 'inherent', header: 'INHERENT', width: 112, type: 'enum', renderKind: 'rating', editable: true, enumOptions: [...RATINGS] },
    { id: 'department', header: 'DEPARTMENT', width: 150, type: 'enum', renderKind: 'deptPill', editable: true, enumOptions: [...DEPTS] },
    { id: 'owner', header: 'RISK MANAGER', width: 168, type: 'text', renderKind: 'owner', editable: true },
    { id: 'dueDate', header: 'DUE DATE', width: 112, type: 'date', renderKind: 'date', editable: true },
  ];
}

export function buildMockStore(rowCount: number, columns: ColumnDef[]): RowStore {
  const ids: string[] = [];
  const values: Record<string, unknown>[] = [];
  for (let r = 0; r < rowCount; r++) {
    const id = `row-${r}`;
    ids.push(id);
    const rec: Record<string, unknown> = {};
    for (const col of columns) {
      rec[col.id] = mockValue(r, col);
    }
    values.push(rec);
  }
  return new RowStore({ ids, values });
}
