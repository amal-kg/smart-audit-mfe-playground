/**
 * Default API base for local dev when the app runs on localhost. This avoids relying on
 * `fileReplacements` for the remote bundle when the host is served via native federation
 * (the remote chunk may still be built with this file, not `environment.development.ts`).
 *
 * For deployed builds, set `riskTableApiBaseUrl` in a prod environment file or keep hostname
 * non-localhost so the default stays empty (embedded mock only).
 */
function resolveRiskTableApiBaseUrl(): string {
  try {
    const loc = (globalThis as unknown as { location?: { hostname: string } }).location;
    const h = loc?.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return 'http://localhost:4100';
    }
  } catch {
    /* non-browser */
  }
  return '';
}

export const environment = {
  production: true,
  /** Empty on non-localhost; local dev uses `http://localhost:4100` unless overridden in `environment.development.ts`. */
  riskTableApiBaseUrl: resolveRiskTableApiBaseUrl(),
  /** Query `mainRows` when calling GET .../api/risk-table/page */
  riskTableApiDefaultMainRows: 3000,
};
