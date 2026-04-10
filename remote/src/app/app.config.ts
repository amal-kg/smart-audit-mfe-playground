import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';

/**
 * `RiskTableDemoStore` is provided on {@link SmartAuditDemoComponent} for federation.
 * Remote data uses {@link RiskTableApiService} (`fetch`), not `HttpClient`, to avoid federation import issues.
 */
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes)],
};
