/** Flatten cell values to searchable strings for demo filtering */
export function rowMatchesSearch(values: Record<string, unknown>, q: string): boolean {
  if (!q) return true;
  const hay = JSON.stringify(values).toLowerCase();
  return hay.includes(q);
}
