import type { NestedSectionTemplate } from '../models/risk-table.models';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Inner HTML for the floating preview (root element gets `nested-section-drag-float` + accent class). */
export function buildNestedSectionFloatInnerHtml(section: NestedSectionTemplate): string {
  const title = escapeHtml(section.title);
  return `<span class="nested-section-drag-float-title">${title}</span>`;
}
