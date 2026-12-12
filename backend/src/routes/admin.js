import express from 'express';
import { z } from 'zod';
import { dbStore } from '../db/index.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { haversineMeters } from '../services/osrm.js';

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/users', async (_req, res, next) => {
  try {
    const users = await dbStore.listUsers();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.get('/reports', async (req, res, next) => {
  try {
    const { category, status } = req.query;
    const reports = await dbStore.listPublicReports({
      category: category || undefined,
      status: status || undefined,
      includeRejected: true,
    });

    // Detect potential spatial duplicates within 150m & same category
    const duplicatePairs = [];
    for (let i = 0; i < reports.length; i++) {
      for (let j = i + 1; j < reports.length; j++) {
        if (reports[i].category === reports[j].category) {
          const dist = haversineMeters(
            reports[i].latitude,
            reports[i].longitude,
            reports[j].latitude,
            reports[j].longitude
          );
          if (dist <= 150) {
            duplicatePairs.push({
              reportA: reports[i].id,
              reportB: reports[j].id,
              category: reports[i].category,
              distanceMeters: Math.round(dist),
            });
          }
        }
      }
    }

    res.json({ reports, duplicatePairs });
  } catch (err) {
    next(err);
  }
});

const moderateSchema = z.object({
  status: z.enum(['Pending', 'Under Review', 'Verified', 'Rejected']),
  notes: z.string().trim().max(500).optional(),
  duplicate_of_id: z.string().optional().nullable(),
});

router.patch('/reports/:id/moderate', async (req, res, next) => {
  try {
    const { status, notes, duplicate_of_id } = moderateSchema.parse(req.body);
    const updated = await dbStore.moderateReport({
      reportId: req.params.id,
      moderatorId: req.user.id,
      newStatus: status,
      notes,
      duplicateOfId: duplicate_of_id,
    });
    if (!updated) return res.status(404).json({ error: 'Report not found.' });
    const verifications = await dbStore.listReportVerifications(req.params.id);
    res.json({ report: updated, verifications });
  } catch (err) {
    next(err);
  }
});

router.get('/feedback', async (_req, res, next) => {
  try {
    const feedback = await dbStore.listFeedback();
    res.json({ feedback });
  } catch (err) {
    next(err);
  }
});

router.patch('/feedback/:id', async (req, res, next) => {
  try {
    const status = z.enum(['Open', 'Reviewed', 'Resolved']).parse(req.body.status);
    const updated = await dbStore.updateFeedbackStatus(req.params.id, status);
    res.json({ feedback: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
