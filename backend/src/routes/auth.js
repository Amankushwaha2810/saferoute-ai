import express from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env, isSupabaseConfigured } from '../config/env.js';
import { dbStore, storageMode } from '../db/index.js';
import { sqliteStore } from '../db/sqliteStore.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

function signLocalToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, full_name: user.full_name || '' },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

router.get('/config', (_req, res) => {
  res.json({
    authProvider: isSupabaseConfigured ? 'supabase' : 'local_sqlite',
    storageMode,
  });
});

const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email('Valid email required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone_number: z.string().trim().optional().nullable(),
});

router.post('/register', async (req, res, next) => {
  try {
    if (isSupabaseConfigured) {
      return res.status(400).json({ error: 'Use Supabase client authentication when Supabase is configured.' });
    }
    const data = registerSchema.parse(req.body);
    const existing = await sqliteStore.findUserByEmail(data.email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    const user = await sqliteStore.createUser(data);
    const token = signLocalToken(user);
    return res.status(201).json({ user, token });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

router.post('/login', async (req, res, next) => {
  try {
    if (isSupabaseConfigured) {
      return res.status(400).json({ error: 'Use Supabase client authentication when Supabase is configured.' });
    }
    const { email, password } = loginSchema.parse(req.body);
    const userRow = await sqliteStore.findUserByEmail(email);
    const valid = await sqliteStore.verifyPassword(userRow, password);
    if (!userRow || !valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const user = await sqliteStore.findUserById(userRow.id);
    const token = signLocalToken(user);
    return res.json({ user, token });
  } catch (err) {
    next(err);
  }
});

const resetSchema = z.object({
  email: z.string().trim().email(),
  new_password: z.string().min(6),
});

router.post('/reset-password', async (req, res, next) => {
  try {
    if (isSupabaseConfigured) {
      return res.status(400).json({ error: 'Use Supabase resetPasswordForEmail when Supabase is configured.' });
    }
    const { email, new_password } = resetSchema.parse(req.body);
    const updated = await sqliteStore.updatePasswordByEmail(email, new_password);
    if (!updated) {
      return res.status(404).json({ error: 'No account found for this email address.' });
    }
    return res.json({ message: 'Password updated successfully. You may now log in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const profile = await dbStore.findUserById(req.user.id);
    res.json({ user: profile || req.user });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  phone_number: z.string().trim().max(30).optional().nullable(),
  avatar_url: z.string().trim().max(200000).optional().nullable(),
  emergency_contact_summary: z.string().trim().max(200).optional().nullable(),
});

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const updates = updateProfileSchema.parse(req.body);
    const updated = await dbStore.updateProfile(req.user.id, updates);
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
