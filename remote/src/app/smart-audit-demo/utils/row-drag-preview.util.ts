import type { ColumnSchema, OptionItem, OptionsPool, RowData, TableSchema } from '../models/risk-table.models';

export function formatPreviewValue(col: ColumnSchema, raw: unknown, pool: OptionsPool): string {
  if (raw === null || raw === undefined) return '—';
  switch (col.cellType) {
    case 'idLink':
      if (typeof raw === 'object' && raw !== null && 'code' in raw) {
        return String((raw as { code?: string }).code ?? '');
      }
      return String(raw);
    case 'text':
    case 'readonly':
      return String(raw);
    case 'date':
      return String(raw);
    case 'label': {
      const key = (col.optionsKey ?? 'riskTypes') as keyof OptionsPool;
      const opts = pool[key] as OptionItem[] | undefined;
      if (opts && typeof raw === 'string') {
        return opts.find((o) => o.value === raw)?.label ?? raw;
      }
      return String(raw);
    }
    case 'status': {
      const key = (col.optionsKey ?? 'residualRatings') as keyof OptionsPool;
      const opts = pool[key] as OptionItem[] | undefined;
      if (opts && typeof raw === 'string') {
        return opts.find((o) => o.value === raw)?.label ?? raw;
      }
      return String(raw);
    }
    case 'select': {
      const opts = pool.departments;
      if (typeof raw === 'string') {
        return opts.find((o) => o.value === raw)?.label ?? raw;
      }
      return String(raw);
    }
    case 'user': {
      if (typeof raw === 'string') {
        return pool.users.find((u) => u.id === raw)?.name ?? raw;
      }
      return String(raw);
    }
    default:
      return String(raw);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Inline styles so the drag float looks like a real table row even when global CSS
 * is not loaded (e.g. remote MFE mounted in a host that does not bundle styles.scss).
 */
const ST_TABLE =
  'width:100%;border-collapse:collapse;table-layout:fixed;background:#fff;border:1px solid #e2e8f0;margin:0;';
const ST_LEAD =
  'background:#fafbfc;border-right:1px solid #eef2f7;text-align:center;vertical-align:middle;';
const ST_TD_SEL = `${ST_LEAD}padding:6px 4px;width:44px;`;
const ST_TD_GRIP = `${ST_LEAD}padding:6px 4px;color:#6b7280;font-size:16px;width:32px;`;
const ST_TD_EXP = `${ST_LEAD}padding:6px 4px;color:#6b7280;font-size:16px;width:40px;`;
const ST_TD_DATA =
  'padding:6px 10px;background:#fff;border-right:1px solid #eef2f7;font-size:12px;font-weight:500;color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle;';
const ST_TD_ID = `${ST_TD_DATA}color:#2563eb;font-weight:600;`;
const ST_CHK =
  'display:inline-block;width:14px;height:14px;border:1px solid #d1d5db;border-radius:3px;background:#fff;vertical-align:middle;box-sizing:border-box;';

/** Table-based row preview — horizontal layout is reliable (unlike flex + setDragImage). */
export function buildRowDragFloatTableHtml(
  row: RowData,
  schema: TableSchema,
  pool: OptionsPool,
  showExpand: boolean,
): string {
  const tds = schema.columns
    .map((col) => {
      const text = formatPreviewValue(col, row.values[col.id], pool);
      const t = escapeHtml(text);
      const cls =
        col.cellType === 'idLink' ? 'risk-drag-td risk-drag-td-id' : 'risk-drag-td';
      const st = col.cellType === 'idLink' ? ST_TD_ID : ST_TD_DATA;
      return `<td class="${cls}" style="${st}" title="${t}">${t}</td>`;
    })
    .join('');

  const exp = showExpand ? '›' : '';
  const restCols = schema.columns.map(() => '<col />').join('');

  return `
<table class="risk-drag-float-table" style="${ST_TABLE}" cellpadding="0" cellspacing="0" role="presentation">
<colgroup>
<col class="risk-drag-col-sel" style="width:44px" />
<col class="risk-drag-col-grip" style="width:32px" />
<col class="risk-drag-col-exp" style="width:40px" />
${restCols}
</colgroup>
<tbody>
<tr>
<td class="risk-drag-td-lead risk-drag-td-sel" style="${ST_TD_SEL}"><span class="risk-drag-chk-icon" style="${ST_CHK}"></span></td>
<td class="risk-drag-td-lead risk-drag-td-grip" style="${ST_TD_GRIP}">⋮</td>
<td class="risk-drag-td-lead risk-drag-td-exp" style="${ST_TD_EXP}">${exp}</td>
${tds}
</tr>
</tbody>
</table>
`;
}

/** Inline styles for the pointer-drag float root (pairs with global .risk-drag-float). */
export function applyRiskDragFloatShellStyles(el: HTMLElement): void {
  el.style.boxSizing = 'border-box';
  el.style.background = '#fff';
  el.style.border = '2px solid #2563eb';
  el.style.borderRadius = '10px';
  el.style.overflow = 'hidden';
  el.style.opacity = '1';
  el.style.boxShadow =
    '0 0 0 1px rgba(255,255,255,0.9) inset, 0 2px 0 rgba(37,99,235,0.12), 0 18px 42px -8px rgba(15,23,42,0.28), 0 8px 20px -6px rgba(37,99,235,0.18)';
  el.style.fontFamily = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
}
