/**
 * Serves `RiskTablePageConfig` JSON for the smart-audit remote app.
 * Reuses the same generator as the Angular mock (`buildRiskTablePageConfig`).
 */
import cors from 'cors';
import express from 'express';
import { buildRiskTablePageConfig } from '../remote/src/app/smart-audit-demo/mock-api/risk-table.data.ts';

const app = express();
const port = Number(process.env.PORT) || 4100;

app.use(cors({ origin: true }));

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'risk-table-api' });
});

app.get('/api/risk-table/page', (req, res) => {
  const raw = req.query.mainRows;
  const parsed = typeof raw === 'string' ? parseInt(raw, 10) : NaN;
  const mainRows = Number.isFinite(parsed) ? Math.min(50_000, Math.max(1, parsed)) : 2000;
  try {
    const page = buildRiskTablePageConfig(mainRows);
    res.json(page);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.listen(port, () => {
  console.log(`Risk table API listening on http://localhost:${port}`);
  console.log(`  GET /api/risk-table/page?mainRows=2000`);
});
