import express from 'express';
import { z } from 'zod';
import { dbStore } from '../db/index.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { generateCandidateRoutes, polylineBoundingBox } from '../services/osrm.js';
import { fetchCorridorOsmContext } from '../services/overpass.js';
import { analyzeRouteSafety, rankAndRecommendRoutes } from '../services/safetyEngine.js';

const router = express.Router();

const analyzeSchema = z.object({
  origin: z.object({
    name: z.string().optional().default('Origin'),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  destination: z.object({
    name: z.string().optional().default('Destination'),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  mode: z.enum(['driving', 'foot']).optional().default('driving'),
  preference: z.enum(['Safety First', 'Balanced', 'Time Saving']).optional().default('Balanced'),
  departureTime: z.string().optional().nullable(),
  logSearch: z.boolean().optional().default(true),
});

router.post('/analyze', optionalAuth, async (req, res, next) => {
  try {
    const input = analyzeSchema.parse(req.body);
    const candidates = await generateCandidateRoutes({
      origin: input.origin,
      destination: input.destination,
      mode: input.mode,
    });

    const allCoords = candidates.flatMap((c) => c.geometry.coordinates);
    const bbox = polylineBoundingBox(allCoords, 400);

    const [osmContext, nearbyReports] = await Promise.all([
      fetchCorridorOsmContext(allCoords),
      dbStore.listReportsNear(bbox.minLat, bbox.maxLat, bbox.minLng, bbox.maxLng),
    ]);

    const analyzed = candidates.map((route) => ({
      ...route,
      safety: analyzeRouteSafety({
        route,
        osmContext,
        nearbyReports,
        mode: input.mode,
      }),
    }));

    const ranked = rankAndRecommendRoutes(analyzed, input.preference);
    const top = ranked[0];

    if (input.logSearch) {
      await dbStore.logRouteSearch({
        user_id: req.user?.id || null,
        origin_name: input.origin.name,
        origin_lat: input.origin.lat,
        origin_lng: input.origin.lng,
        destination_name: input.destination.name,
        destination_lat: input.destination.lat,
        destination_lng: input.destination.lng,
        departure_time: input.departureTime || new Date().toISOString(),
        preference: input.preference,
        selected_route_label: top?.primaryLabel || null,
        selected_safety_score: top?.safety?.safetyScore ?? null,
      });
    }

    res.json({
      origin: input.origin,
      destination: input.destination,
      mode: input.mode,
      preference: input.preference,
      departureTime: input.departureTime || new Date().toISOString(),
      osmContextAvailable: osmContext.available,
      osmNote: osmContext.available
        ? 'Live OpenStreetMap tags evaluated for lighting, amenities, and public facilities.'
        : osmContext.reason,
      routes: ranked,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', requireAuth, async (req, res, next) => {
  try {
    const history = await dbStore.listRouteHistory(req.user.id);
    res.json({ history });
  } catch (err) {
    next(err);
  }
});

export default router;
