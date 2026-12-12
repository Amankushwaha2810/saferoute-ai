import express from 'express';
import { z } from 'zod';
import { dbStore } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { findNearbyEmergencyServices } from '../services/overpass.js';

const router = express.Router();

const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  relationship: z.string().trim().max(60).optional().nullable(),
  phone: z.string().trim().min(4).max(30),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  is_primary: z.boolean().optional().default(false),
});

router.get('/contacts', requireAuth, async (req, res, next) => {
  try {
    const contacts = await dbStore.listEmergencyContacts(req.user.id);
    res.json({ contacts });
  } catch (err) {
    next(err);
  }
});

router.post('/contacts', requireAuth, async (req, res, next) => {
  try {
    const data = contactSchema.parse(req.body);
    const contact = await dbStore.createEmergencyContact(req.user.id, {
      ...data,
      email: data.email || null,
    });
    res.status(201).json({ contact });
  } catch (err) {
    next(err);
  }
});

router.delete('/contacts/:id', requireAuth, async (req, res, next) => {
  try {
    await dbStore.deleteEmergencyContact(req.user.id, req.params.id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

const trustedSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  share_location_enabled: z.boolean().optional().default(false),
  notes: z.string().trim().max(250).optional().nullable(),
});

router.get('/trusted', requireAuth, async (req, res, next) => {
  try {
    const contacts = await dbStore.listTrustedContacts(req.user.id);
    res.json({ contacts });
  } catch (err) {
    next(err);
  }
});

router.post('/trusted', requireAuth, async (req, res, next) => {
  try {
    const data = trustedSchema.parse(req.body);
    const contact = await dbStore.createTrustedContact(req.user.id, {
      ...data,
      email: data.email || null,
    });
    res.status(201).json({ contact });
  } catch (err) {
    next(err);
  }
});

router.patch('/trusted/:id', requireAuth, async (req, res, next) => {
  try {
    const enabled = Boolean(req.body.share_location_enabled);
    const contact = await dbStore.toggleTrustedContactShare(req.user.id, req.params.id, enabled);
    res.json({ contact });
  } catch (err) {
    next(err);
  }
});

router.delete('/trusted/:id', requireAuth, async (req, res, next) => {
  try {
    await dbStore.deleteTrustedContact(req.user.id, req.params.id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.get('/nearby-services', async (req, res, next) => {
  try {
    const radius = Math.min(8000, Math.max(500, Number(req.query.radius || 4000)));
    const hasOrigin =
      Number.isFinite(Number(req.query.originLat)) &&
      Number.isFinite(Number(req.query.originLng)) &&
      req.query.originLat !== '' &&
      req.query.originLng !== '';
    const hasDest =
      Number.isFinite(Number(req.query.destLat)) &&
      Number.isFinite(Number(req.query.destLng)) &&
      req.query.destLat !== '' &&
      req.query.destLng !== '';

    if (hasOrigin || hasDest) {
      const startResult = hasOrigin
        ? await findNearbyEmergencyServices(
            Number(req.query.originLat),
            Number(req.query.originLng),
            radius
          )
        : null;
      const destResult = hasDest
        ? await findNearbyEmergencyServices(
            Number(req.query.destLat),
            Number(req.query.destLng),
            radius
          )
        : null;

      return res.json({
        available: Boolean(startResult?.available || destResult?.available),
        radiusMeters: radius,
        source: startResult?.source || destResult?.source || 'OpenStreetMap',
        startingPoint: startResult,
        destinationPoint: destResult,
        policeStations: startResult?.policeStations || destResult?.policeStations || [],
        hospitals: startResult?.hospitals || destResult?.hospitals || [],
      });
    }

    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid lat/lng or originLat/originLng parameters are required.' });
    }
    const result = await findNearbyEmergencyServices(lat, lng, radius);
    res.json({ ...result, radiusMeters: radius });
  } catch (err) {
    next(err);
  }
});

export default router;
