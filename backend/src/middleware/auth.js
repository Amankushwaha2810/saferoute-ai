import jwt from 'jsonwebtoken';
import { env, isSupabaseConfigured } from '../config/env.js';
import { dbStore } from '../db/index.js';
import { sqliteStore } from '../db/sqliteStore.js';
import { supabaseAdmin } from '../db/supabaseStore.js';

export async function optionalAuth(req, _res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }
    const token = header.slice(7).trim();
    if (!token) {
      req.user = null;
      return next();
    }

    if (isSupabaseConfigured && supabaseAdmin) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && data?.user) {
        const profile = await dbStore.findUserById(data.user.id);
        req.user = profile || { id: data.user.id, email: data.user.email, role: 'user', full_name: '' };
        return next();
      }
      req.user = null;
      return next();
    }

    const payload = jwt.verify(token, env.jwtSecret);
    let user = await dbStore.findUserById(payload.sub);
    if (!user && payload.sub) {
      user = await sqliteStore.ensureShadowProfile({
        id: payload.sub,
        email: payload.email,
        full_name: payload.full_name || '',
        role: payload.role || 'user',
      });
    }
    req.user = user || null;
    return next();
  } catch {
    req.user = null;
    return next();
  }
}

export async function requireAuth(req, res, next) {
  await optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    return next();
  });
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!['admin', 'moderator'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Moderator or administrator privileges required.' });
  }
  return next();
}
