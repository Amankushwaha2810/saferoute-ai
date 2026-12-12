import express from 'express';
import { z } from 'zod';
import { dbStore } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { haversineMeters, pointToPolylineMeters } from '../services/osrm.js';

const router = express.Router();

export const REPORT_CATEGORIES = [
  'Poor street lighting',
  'Harassment or threatening behaviour',
  'Isolated road',
  'Road obstruction',
  'Suspicious activity',
  'Road damage',
  'Other safety concern',
];

const createReportSchema = z.object({
  category: z.enum([
    'Poor street lighting',
    'Harassment or threatening behaviour',
    'Isolated road',
    'Road obstruction',
    'Suspicious activity',
    'Road damage',
    'Other safety concern',
  ]),
  severity: z.enum(['Low', 'Medium', 'High', 'Critical']),
  title: z.string().trim().max(120).optional(),
  description: z.string().trim().min(10, 'Please provide at least 10 characters describing the concern.').max(1500),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  location_name: z.string().trim().max(250).optional().nullable(),
  area_name: z.string().trim().max(120).optional().nullable(),
  incident_time: z.string().optional(),
  gps_captured_with_consent: z.boolean().optional().default(false),
  image_url: z.string().max(1500000).optional().nullable(),
  mime_type: z.string().max(60).optional().nullable(),
});

// Public endpoint - NEVER exposes user_id or PII
// Supports global multi-region listing OR filtering around Starting Point + Destination Point + corridor
router.get('/', async (req, res, next) => {
  try {
    const {
      category,
      status,
      fromDate,
      toDate,
      originLat,
      originLng,
      destLat,
      destLng,
      radiusKm,
    } = req.query;

    let reports = await dbStore.listPublicReports({
      category: category || undefined,
      status: status || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      includeRejected: false,
    });

    const hasOrigin = Number.isFinite(Number(originLat)) && Number.isFinite(Number(originLng)) && originLat !== '' && originLng !== '';
    const hasDest = Number.isFinite(Number(destLat)) && Number.isFinite(Number(destLng)) && destLat !== '' && destLng !== '';
    const radiusMeters = Math.max(500, Math.min(100000, Number(radiusKm || 5) * 1000));

    if (hasOrigin || hasDest) {
      const oLat = Number(originLat);
      const oLng = Number(originLng);
      const dLat = Number(destLat);
      const dLng = Number(destLng);

      reports = reports
        .map((r) => {
          const distStart = hasOrigin ? haversineMeters(r.latitude, r.longitude, oLat, oLng) : Infinity;
          const distDest = hasDest ? haversineMeters(r.latitude, r.longitude, dLat, dLng) : Infinity;
          const distLine =
            hasOrigin && hasDest
              ? pointToPolylineMeters(r.latitude, r.longitude, [
                  [oLng, oLat],
                  [dLng, dLat],
                ])
              : Infinity;

          const nearStart = distStart <= radiusMeters;
          const nearDestination = distDest <= radiusMeters;
          const nearCorridor = distLine <= radiusMeters;
          if (!nearStart && !nearDestination && !nearCorridor) return null;

          const zone = nearStart && nearDestination
            ? 'Near Start & Destination'
            : nearStart
            ? 'Near Starting Point'
            : nearDestination
            ? 'Near Destination'
            : 'Along Route Corridor';

          return {
            ...r,
            matchZone: zone,
            distanceMeters: Math.round(Math.min(distStart, distDest, distLine)),
          };
        })
        .filter(Boolean);
    }

    res.json({ reports });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = createReportSchema.parse(req.body);

    // Duplicate prevention: check same category within 100 meters in last 24 hours
    const recentSameCat = await dbStore.findRecentNearbySameCategory({
      latitude: data.latitude,
      longitude: data.longitude,
      category: data.category,
      hours: 24,
    });

    const nearbyDuplicate = recentSameCat.find(
      (r) => haversineMeters(data.latitude, data.longitude, r.latitude, r.longitude) <= 100
    );

    if (nearbyDuplicate) {
      return res.status(409).json({
        error: 'A similar report in this category was already submitted within 100 meters in the last 24 hours.',
        duplicateReportId: nearbyDuplicate.id,
      });
    }

    const report = await dbStore.createReport({
      ...data,
      user_id: req.user.id,
    });
    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/flag', requireAuth, async (req, res, next) => {
  try {
    const updated = await dbStore.flagReport(req.params.id);
    if (!updated) return res.status(404).json({ error: 'Report not found.' });
    res.json({ report: updated, message: 'Report flagged for moderator review.' });
  } catch (err) {
    next(err);
  }
});

export default router;
