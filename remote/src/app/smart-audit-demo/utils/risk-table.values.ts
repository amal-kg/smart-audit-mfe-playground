import type { TableSchema } from '../models/risk-table.models';

let idCounter = 40000;

function nextCode(): string {
  idCounter += 1;
  return `RK-${idCounter}`;
}

export function emptyValuesForSchema(schema: TableSchema): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const col of schema.columns) {
    switch (col.cellType) {
      case 'idLink':
        out[col.id] = { code: nextCode(), linkHref: '#' };
        break;
      case 'text':
      case 'readonly':
        out[col.id] = '';
        break;
      case 'number':
        out[col.id] = 0;
        break;
      case 'date':
        out[col.id] = new Date().toISOString().slice(0, 10);
        break;
      case 'select':
        out[col.id] = 'hr';
        break;
      case 'label':
        out[col.id] = 'operational';
        break;
      case 'status':
        out[col.id] = 'low';
        break;
      case 'user':
        out[col.id] = 'u1';
        break;
      default:
        out[col.id] = null;
    }
  }
  return out;
}
