import express from 'express';
import { z } from 'zod';
import { dbStore } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const savedLocationSchema = z.object({
  label: z.string().trim().min(1).max(80),
  address: z.string().trim().min(2).max(250),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  category: z.string().trim().max(40).optional().default('Other'),
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const locations = await dbStore.listSavedLocations(req.user.id);
    res.json({ locations });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = savedLocationSchema.parse(req.body);
    const location = await dbStore.createSavedLocation(req.user.id, data);
    res.status(201).json({ location });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    await dbStore.deleteSavedLocation(req.user.id, req.params.id);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
