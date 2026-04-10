# Risk table API (demo / perf)

Returns JSON that matches Angular `RiskTablePageConfig` from `GET /api/risk-table/page`.

## Run locally

From repo root:

```bash
npm install --prefix api-server
npm run start:api
```

Or:

```bash
cd api-server && npm install && npm start
```

Default URL: `http://localhost:4100/api/risk-table/page`

Query:

- `mainRows` — number of main grid rows (clamped 1–50000). Example: `?mainRows=2000`.

The Angular remote (`npm run start:remote` with **development** build) uses `environment.development.ts`, which points `riskTableApiBaseUrl` at `http://localhost:4100`, so the app loads this API on startup.

## Deploy as your “remote URL”

1. Host this small Node service (Railway, Render, Fly.io, Azure App Service, etc.).
2. Set the public `https://…` origin in `remote/src/environments/environment.ts` as `riskTableApiBaseUrl` (no trailing slash).
3. Build the remote app for production.

Ensure the platform sets `PORT` if required; the server reads `process.env.PORT`.

## CORS

`cors({ origin: true })` allows browser calls from any origin. Tighten for production if needed.
