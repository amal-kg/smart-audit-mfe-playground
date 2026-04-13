import type { ColumnDef } from './column-def';

export interface FormattedCell {
  text: string;
  cssClass?: string;
}

export type RiskTone = 'operational' | 'financial' | 'compliance';
export type RatingTone = 'low' | 'medium' | 'high' | 'critical';

export function formatCellValue(value: unknown, col: ColumnDef): FormattedCell {
  if (value === null || value === undefined) {
    return { text: '', cssClass: 'rg-cell--empty' };
  }
  switch (col.type) {
    case 'boolean':
      return { text: value ? 'Yes' : 'No', cssClass: value ? 'rg-cell--bool-true' : 'rg-cell--bool-false' };
    case 'number':
      return { text: typeof value === 'number' ? String(value) : String(value) };
    case 'date':
      return { text: String(value) };
    case 'enum':
      return { text: String(value) };
    default:
      return { text: String(value) };
  }
}

export function parseRiskTone(v: unknown): RiskTone {
  const s = String(v ?? '').toLowerCase();
  if (s === 'operational' || s === 'financial' || s === 'compliance') return s;
  return 'operational';
}

export function riskTypeLabel(v: unknown): string {
  const t = parseRiskTone(v);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function parseRatingTone(v: unknown): RatingTone {
  const s = String(v ?? '').toLowerCase();
  if (s === 'low' || s === 'medium' || s === 'high' || s === 'critical') return s;
  return 'low';
}

export function ratingLabel(v: unknown): string {
  const t = parseRatingTone(v);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function ownerInitials(name: unknown): string {
  const s = String(name ?? '').trim();
  if (!s) return '?';
  const parts = s.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0]!.charAt(0) + parts[1]!.charAt(0)).toUpperCase();
  }
  return s.slice(0, 2).toUpperCase();
}
