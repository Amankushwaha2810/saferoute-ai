import express from 'express';
import { reverseGeocode, searchLocations } from '../services/nominatim.js';

const router = express.Router();

router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({ results: [] });
    }
    const limit = Math.min(10, Math.max(1, Number(req.query.limit || 6)));
    const results = await searchLocations(q, limit);
    res.json({ results, source: 'OpenStreetMap Nominatim' });
  } catch (err) {
    next(err);
  }
});

router.get('/reverse', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    }
    const result = await reverseGeocode(lat, lng);
    res.json({ result, source: 'OpenStreetMap Nominatim' });
  } catch (err) {
    next(err);
  }
});

export default router;
