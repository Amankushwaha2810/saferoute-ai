import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from './config/env.js';
import { dbStore, storageMode } from './db/index.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.js';
import geocodeRoutes from './routes/geocode.js';
import routeRoutes from './routes/routes.js';
import reportRoutes from './routes/reports.js';
import emergencyRoutes from './routes/emergency.js';
import locationRoutes from './routes/locations.js';
import analyticsRoutes from './routes/analytics.js';
import adminRoutes from './routes/admin.js';
import guardianRoutes from './routes/guardian.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.VERCEL
      ? true
      : [env.frontendUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'SafeRoute AI API',
    storageMode,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/geocode', geocodeRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/guardian', guardianRoutes);

const feedbackSchema = z.object({
  category: z.string().trim().max(60).optional().default('General'),
  rating: z.number().int().min(1).max(5).optional(),
  message: z.string().trim().min(5).max(1000),
});

app.post('/api/feedback', requireAuth, async (req, res, next) => {
  try {
    const data = feedbackSchema.parse(req.body);
    const created = await dbStore.createFeedback(req.user.id, data);
    res.status(201).json({ feedback: created });
  } catch (err) {
    next(err);
  }
});

app.use(errorHandler);

if (!process.env.VERCEL) {
  app.listen(env.port, () => {
    console.log(`SafeRoute AI backend listening on http://localhost:${env.port} (${storageMode})`);
  });
}

export default app;
