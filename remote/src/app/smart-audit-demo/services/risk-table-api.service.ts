import { Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';
import type { RiskTablePageConfig } from '../models/risk-table.models';
import { environment } from '../../../environments/environment';

/**
 * Uses `fetch` instead of `HttpClient` so native federation does not need to resolve
 * `@angular/common/http` (avoids dev-server returning HTML for that specifier).
 */
@Injectable({ providedIn: 'root' })
export class RiskTableApiService {
  /**
   * GET `{base}/api/risk-table/page` — response body matches {@link RiskTablePageConfig}.
   * @param mainRows optional query; server clamps to a safe range.
   */
  getPage(mainRows?: number): Observable<RiskTablePageConfig> {
    const base = environment.riskTableApiBaseUrl?.replace(/\/$/, '');
    if (!base) {
      throw new Error('riskTableApiBaseUrl is not set');
    }
    const url = new URL(`${base}/api/risk-table/page`);
    if (mainRows != null && Number.isFinite(mainRows)) {
      url.searchParams.set('mainRows', String(Math.floor(mainRows)));
    }
    return from(
      fetch(url.toString()).then(async (res) => {
        if (!res.ok) {
          throw new Error(`Risk table API ${res.status} ${res.statusText}`);
        }
        return res.json() as Promise<RiskTablePageConfig>;
      }),
    );
  }
}
