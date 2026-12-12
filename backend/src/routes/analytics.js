import express from 'express';
import { dbStore } from '../db/index.js';

const router = express.Router();

router.get('/summary', async (_req, res, next) => {
  try {
    const summary = await dbStore.getAnalyticsSummary();
    res.json({
      ...summary,
      disclaimer:
        summary.totals.sampleReports > 0
          ? 'Includes clearly marked sample seed records alongside live user-submitted records. Sample records do not represent real-world crime statistics.'
          : 'Metrics reflect live SafeRoute AI community submissions and route searches only.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
