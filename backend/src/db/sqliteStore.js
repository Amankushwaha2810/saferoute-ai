import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.VERCEL
  ? '/tmp/saferoute.db'
  : path.resolve(__dirname, '../../data/saferoute.db');

import fs from 'node:fs';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      phone_number TEXT,
      avatar_url TEXT,
      emergency_contact_summary TEXT,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS emergency_contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      relationship TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trusted_contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      share_location_enabled INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS safety_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      title TEXT,
      description TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      location_name TEXT,
      area_name TEXT,
      incident_time TEXT NOT NULL,
      gps_captured_with_consent INTEGER NOT NULL DEFAULT 0,
      flag_count INTEGER NOT NULL DEFAULT 0,
      duplicate_of_id TEXT REFERENCES safety_reports(id) ON DELETE SET NULL,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_images (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL REFERENCES safety_reports(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      mime_type TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_verifications (
      id TEXT PRIMARY KEY,
      report_id TEXT NOT NULL REFERENCES safety_reports(id) ON DELETE CASCADE,
      moderator_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      previous_status TEXT NOT NULL,
      new_status TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS route_searches (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      origin_name TEXT NOT NULL,
      origin_lat REAL NOT NULL,
      origin_lng REAL NOT NULL,
      destination_name TEXT NOT NULL,
      destination_lat REAL NOT NULL,
      destination_lng REAL NOT NULL,
      departure_time TEXT,
      preference TEXT NOT NULL DEFAULT 'Balanced',
      selected_route_label TEXT,
      selected_safety_score REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_locations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      address TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      category TEXT DEFAULT 'Other',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      category TEXT NOT NULL DEFAULT 'General',
      rating INTEGER,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

function seedDefaults() {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM profiles').get().c;
  const now = new Date().toISOString();

  if (userCount === 0) {
    const adminId = '00000000-0000-4000-8000-000000000001';
    const userId = '00000000-0000-4000-8000-000000000002';
    const adminHash = bcrypt.hashSync('Admin@1234', 10);
    const userHash = bcrypt.hashSync('Traveler@1234', 10);

    const insertUser = db.prepare(`
      INSERT INTO profiles (id, full_name, email, password_hash, phone_number, emergency_contact_summary, role, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUser.run(adminId, 'Aarav Sharma (Moderator)', 'admin@saferoute.local', adminHash, '+91-9800000001', '112 / Family Contact', 'admin', now, now);
    insertUser.run(userId, 'Priya Nair', 'demo@saferoute.local', userHash, '+91-9800000002', 'Meera Nair (+91-9800000099)', 'user', now, now);

    db.prepare(`
      INSERT INTO emergency_contacts (id, user_id, name, relationship, phone, email, is_primary, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('00000000-0000-4000-8000-000000000101', userId, 'Meera Nair', 'Sister', '+91-9800000099', 'meera@example.com', 1, now, now);

    db.prepare(`
      INSERT INTO saved_locations (id, user_id, label, address, latitude, longitude, category, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('00000000-0000-4000-8000-000000000201', userId, 'Connaught Place Metro', 'Connaught Place, New Delhi', 28.6315, 77.2167, 'Transit', now, now);
  }

  const sampleCount = db.prepare('SELECT COUNT(*) as c FROM safety_reports WHERE is_sample = 1').get().c;
  if (sampleCount < 8) {
    db.prepare('DELETE FROM safety_reports WHERE is_sample = 1').run();
    const sampleReports = [
      {
        category: 'Poor street lighting',
        severity: 'High',
        status: 'Verified',
        title: 'Dark stretch near service lane',
        description: '[Sample Data] Multiple streetlamps reported non-functional along this outer service road segment after 9 PM.',
        latitude: 28.6289,
        longitude: 77.2065,
        location_name: 'Barakhamba Service Lane, New Delhi',
        area_name: 'Connaught Place, Delhi',
        daysAgo: 1,
      },
      {
        category: 'Road damage',
        severity: 'Medium',
        status: 'Pending',
        title: 'Uneven pavement & broken curb',
        description: '[Sample Data] Unmarked excavation edge on left shoulder creates hazard for two-wheelers and pedestrians at night.',
        latitude: 28.6362,
        longitude: 77.2238,
        location_name: 'Minto Road Junction, New Delhi',
        area_name: 'Minto Road, Delhi',
        daysAgo: 3,
      },
      {
        category: 'Isolated road',
        severity: 'Medium',
        status: 'Verified',
        title: 'Low footfall underpass corridor',
        description: '[Sample Data] Very sparse pedestrian activity late at night; limited visibility near Sitapura bypass.',
        latitude: 26.7795,
        longitude: 75.8755,
        location_name: 'Tonk Road / Sitapura Industrial Link, Jaipur',
        area_name: 'Sitapura, Jaipur',
        daysAgo: 6,
      },
      {
        category: 'Poor street lighting',
        severity: 'High',
        status: 'Verified',
        title: 'Unlit stretch near metro feeder road',
        description: '[Sample Data] Streetlight outage reported along 300m approach road to transit stop.',
        latitude: 26.8512,
        longitude: 75.8051,
        location_name: 'Jawahar Lal Nehru Marg Service Lane, Jaipur',
        area_name: 'Malviya Nagar, Jaipur',
        daysAgo: 11,
      },
      {
        category: 'Suspicious activity',
        severity: 'High',
        status: 'Under Review',
        title: 'Unlit parking lot perimeter',
        description: '[Sample Data] Loitering near poorly lit rear exit; awaiting moderator verification.',
        latitude: 12.9716,
        longitude: 77.5946,
        location_name: 'Kasturba Road Rear Gate, Bengaluru',
        area_name: 'MG Road, Bengaluru',
        daysAgo: 17,
      },
      {
        category: 'Poor street lighting',
        severity: 'High',
        status: 'Verified',
        title: 'Tree canopy blocking streetlights',
        description: '[Sample Data] Dense tree cover blocks overhead street lighting along sidewalk for ~250m.',
        latitude: 12.9765,
        longitude: 77.6033,
        location_name: 'Church Street East End, Bengaluru',
        area_name: 'Church Street, Bengaluru',
        daysAgo: 24,
      },
      {
        category: 'Road obstruction',
        severity: 'Medium',
        status: 'Verified',
        title: 'Parked construction machinery narrowing lane',
        description: '[Sample Data] Unlit barricades and parked equipment block pedestrian shoulder near station exit.',
        latitude: 19.0607,
        longitude: 72.8362,
        location_name: 'Linking Road Side Lane, Bandra West, Mumbai',
        area_name: 'Bandra West, Mumbai',
        daysAgo: 32,
      },
      {
        category: 'Isolated road',
        severity: 'High',
        status: 'Verified',
        title: 'Quiet flyover service stretch at night',
        description: '[Sample Data] Minimal night-time activity and closed shops along flyover slip road.',
        latitude: 17.4401,
        longitude: 78.3489,
        location_name: 'Gachibowli Outer Ring Slip Road, Hyderabad',
        area_name: 'Gachibowli, Hyderabad',
        daysAgo: 41,
      },
      {
        category: 'Harassment or threatening behaviour',
        severity: 'Critical',
        status: 'Verified',
        title: 'Repeated late-night verbal harassment near bus bay',
        description: '[Sample Data] Multiple community alerts near unmonitored outer bus stand after 10:30 PM.',
        latitude: 18.5289,
        longitude: 73.8744,
        location_name: 'Pune Station Rear Approach Road, Pune',
        area_name: 'Station Road, Pune',
        daysAgo: 14,
      },
    ];

    const stmt = db.prepare(`
      INSERT INTO safety_reports (
        id, user_id, category, severity, status, title, description,
        latitude, longitude, location_name, area_name, incident_time,
        gps_captured_with_consent, flag_count, is_sample, created_at, updated_at
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 1, ?, ?)
    `);

    for (const r of sampleReports) {
      const t = new Date(Date.now() - r.daysAgo * 86400000).toISOString();
      stmt.run(
        crypto.randomUUID(),
        r.category,
        r.severity,
        r.status,
        r.title,
        r.description,
        r.latitude,
        r.longitude,
        r.location_name,
        r.area_name,
        t,
        t,
        t
      );
    }
  }
}

initSchema();
seedDefaults();

function sanitizeProfile(row) {
  if (!row) return null;
  const { password_hash, ...rest } = row;
  return rest;
}

function sanitizePublicReport(row, images = []) {
  return {
    id: row.id,
    category: row.category,
    severity: row.severity,
    status: row.status,
    title: row.title,
    description: row.description,
    latitude: row.latitude,
    longitude: row.longitude,
    location_name: row.location_name,
    area_name: row.area_name,
    incident_time: row.incident_time,
    flag_count: row.flag_count,
    duplicate_of_id: row.duplicate_of_id,
    is_sample: Boolean(row.is_sample),
    images,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export const sqliteStore = {
  // === AUTH & PROFILES ===
  async findUserByEmail(email) {
    return db.prepare('SELECT * FROM profiles WHERE lower(email) = lower(?)').get(email) || null;
  },

  async findUserById(id) {
    const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id);
    return sanitizeProfile(row);
  },

  async ensureShadowProfile({ id, email, full_name = '', role = 'user' }) {
    const existing = await this.findUserById(id);
    if (existing) return existing;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT OR IGNORE INTO profiles (id, full_name, email, role, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, full_name || email, String(email || `${id}@local`).toLowerCase(), role, now, now);
    return this.findUserById(id);
  },

  async createUser({ full_name, email, password, phone_number, role = 'user' }) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const password_hash = bcrypt.hashSync(password, 10);
    db.prepare(`
      INSERT INTO profiles (id, full_name, email, password_hash, phone_number, role, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, full_name, email.toLowerCase(), password_hash, phone_number || null, role, now, now);
    return sanitizeProfile(db.prepare('SELECT * FROM profiles WHERE id = ?').get(id));
  },

  async verifyPassword(userRow, password) {
    if (!userRow?.password_hash) return false;
    return bcrypt.compareSync(password, userRow.password_hash);
  },

  async updatePasswordByEmail(email, newPassword) {
    const now = new Date().toISOString();
    const hash = bcrypt.hashSync(newPassword, 10);
    const info = db.prepare('UPDATE profiles SET password_hash = ?, updated_at = ? WHERE lower(email) = lower(?)').run(hash, now, email);
    return info.changes > 0;
  },

  async updateProfile(userId, updates) {
    const now = new Date().toISOString();
    const existing = db.prepare('SELECT * FROM profiles WHERE id = ?').get(userId);
    if (!existing) return null;

    db.prepare(`
      UPDATE profiles
      SET full_name = ?, phone_number = ?, avatar_url = ?, emergency_contact_summary = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updates.full_name ?? existing.full_name,
      updates.phone_number !== undefined ? updates.phone_number : existing.phone_number,
      updates.avatar_url !== undefined ? updates.avatar_url : existing.avatar_url,
      updates.emergency_contact_summary !== undefined ? updates.emergency_contact_summary : existing.emergency_contact_summary,
      now,
      userId
    );
    return this.findUserById(userId);
  },

  async listUsers() {
    const rows = db.prepare('SELECT id, full_name, email, phone_number, role, created_at, updated_at FROM profiles ORDER BY created_at DESC').all();
    return rows;
  },

  // === SAFETY REPORTS ===
  async listPublicReports({ category, status, fromDate, toDate, includeRejected = false } = {}) {
    let sql = 'SELECT * FROM safety_reports WHERE 1=1';
    const params = [];
    if (!includeRejected) {
      sql += " AND status <> 'Rejected'";
    }
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (fromDate) {
      sql += ' AND datetime(incident_time) >= datetime(?)';
      params.push(fromDate);
    }
    if (toDate) {
      sql += ' AND datetime(incident_time) <= datetime(?)';
      params.push(toDate);
    }
    sql += ' ORDER BY datetime(incident_time) DESC';

    const rows = db.prepare(sql).all(...params);
    const imgStmt = db.prepare('SELECT id, image_url, mime_type, created_at FROM report_images WHERE report_id = ?');
    return rows.map((r) => sanitizePublicReport(r, imgStmt.all(r.id)));
  },

  async getReportById(id) {
    const row = db.prepare('SELECT * FROM safety_reports WHERE id = ?').get(id);
    if (!row) return null;
    const images = db.prepare('SELECT id, image_url, mime_type, created_at FROM report_images WHERE report_id = ?').all(id);
    return { ...sanitizePublicReport(row, images), user_id: row.user_id };
  },

  async listReportsNear(minLat, maxLat, minLng, maxLng) {
    const rows = db.prepare(`
      SELECT * FROM safety_reports
      WHERE status <> 'Rejected'
        AND latitude BETWEEN ? AND ?
        AND longitude BETWEEN ? AND ?
    `).all(minLat, maxLat, minLng, maxLng);
    return rows.map((r) => sanitizePublicReport(r));
  },

  async findRecentNearbySameCategory({ latitude, longitude, category, hours = 24 }) {
    const cutoff = new Date(Date.now() - hours * 3600000).toISOString();
    const rows = db.prepare(`
      SELECT * FROM safety_reports
      WHERE category = ? AND status <> 'Rejected' AND created_at >= ?
    `).all(category, cutoff);
    return rows;
  },

  async createReport(data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO safety_reports (
        id, user_id, category, severity, status, title, description,
        latitude, longitude, location_name, area_name, incident_time,
        gps_captured_with_consent, flag_count, duplicate_of_id, is_sample, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?)
    `).run(
      id,
      data.user_id,
      data.category,
      data.severity,
      data.title || data.category,
      data.description,
      data.latitude,
      data.longitude,
      data.location_name || null,
      data.area_name || null,
      data.incident_time || now,
      data.gps_captured_with_consent ? 1 : 0,
      data.duplicate_of_id || null,
      now,
      now
    );

    if (data.image_url) {
      db.prepare(`
        INSERT INTO report_images (id, report_id, image_url, mime_type, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(crypto.randomUUID(), id, data.image_url, data.mime_type || 'image/jpeg', now, now);
    }

    return sanitizePublicReport(
      db.prepare('SELECT * FROM safety_reports WHERE id = ?').get(id),
      db.prepare('SELECT id, image_url, mime_type, created_at FROM report_images WHERE report_id = ?').all(id)
    );
  },

  async flagReport(id) {
    const now = new Date().toISOString();
    const info = db.prepare('UPDATE safety_reports SET flag_count = flag_count + 1, updated_at = ? WHERE id = ?').run(now, id);
    if (info.changes === 0) return null;
    const row = db.prepare('SELECT * FROM safety_reports WHERE id = ?').get(id);
    return sanitizePublicReport(row);
  },

  async moderateReport({ reportId, moderatorId, newStatus, notes, duplicateOfId }) {
    const existing = db.prepare('SELECT * FROM safety_reports WHERE id = ?').get(reportId);
    if (!existing) return null;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE safety_reports
      SET status = ?, duplicate_of_id = COALESCE(?, duplicate_of_id), updated_at = ?
      WHERE id = ?
    `).run(newStatus, duplicateOfId || null, now, reportId);

    db.prepare(`
      INSERT INTO report_verifications (id, report_id, moderator_id, previous_status, new_status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), reportId, moderatorId, existing.status, newStatus, notes || null, now, now);

    return sanitizePublicReport(db.prepare('SELECT * FROM safety_reports WHERE id = ?').get(reportId));
  },

  async listReportVerifications(reportId) {
    return db.prepare(`
      SELECT rv.*, p.full_name as moderator_name
      FROM report_verifications rv
      LEFT JOIN profiles p ON rv.moderator_id = p.id
      WHERE rv.report_id = ?
      ORDER BY rv.created_at DESC
    `).all(reportId);
  },

  // === EMERGENCY & TRUSTED CONTACTS ===
  async listEmergencyContacts(userId) {
    return db.prepare('SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY is_primary DESC, created_at DESC').all(userId);
  },

  async createEmergencyContact(userId, data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO emergency_contacts (id, user_id, name, relationship, phone, email, is_primary, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, data.name, data.relationship || null, data.phone, data.email || null, data.is_primary ? 1 : 0, now, now);
    return db.prepare('SELECT * FROM emergency_contacts WHERE id = ?').get(id);
  },

  async deleteEmergencyContact(userId, id) {
    const info = db.prepare('DELETE FROM emergency_contacts WHERE id = ? AND user_id = ?').run(id, userId);
    return info.changes > 0;
  },

  async listTrustedContacts(userId) {
    return db.prepare('SELECT * FROM trusted_contacts WHERE user_id = ? ORDER BY created_at DESC').all(userId);
  },

  async createTrustedContact(userId, data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO trusted_contacts (id, user_id, name, phone, email, share_location_enabled, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, data.name, data.phone || null, data.email || null, data.share_location_enabled ? 1 : 0, data.notes || null, now, now);
    return db.prepare('SELECT * FROM trusted_contacts WHERE id = ?').get(id);
  },

  async toggleTrustedContactShare(userId, id, enabled) {
    const now = new Date().toISOString();
    db.prepare('UPDATE trusted_contacts SET share_location_enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(enabled ? 1 : 0, now, id, userId);
    return db.prepare('SELECT * FROM trusted_contacts WHERE id = ? AND user_id = ?').get(id, userId);
  },

  async deleteTrustedContact(userId, id) {
    const info = db.prepare('DELETE FROM trusted_contacts WHERE id = ? AND user_id = ?').run(id, userId);
    return info.changes > 0;
  },

  // === SAVED LOCATIONS ===
  async listSavedLocations(userId) {
    return db.prepare('SELECT * FROM saved_locations WHERE user_id = ? ORDER BY created_at DESC').all(userId);
  },

  async createSavedLocation(userId, data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO saved_locations (id, user_id, label, address, latitude, longitude, category, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, data.label, data.address, data.latitude, data.longitude, data.category || 'Other', now, now);
    return db.prepare('SELECT * FROM saved_locations WHERE id = ?').get(id);
  },

  async deleteSavedLocation(userId, id) {
    const info = db.prepare('DELETE FROM saved_locations WHERE id = ? AND user_id = ?').run(id, userId);
    return info.changes > 0;
  },

  // === ROUTE SEARCHES ===
  async logRouteSearch(data) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO route_searches (
        id, user_id, origin_name, origin_lat, origin_lng,
        destination_name, destination_lat, destination_lng,
        departure_time, preference, selected_route_label, selected_safety_score,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.user_id || null,
      data.origin_name,
      data.origin_lat,
      data.origin_lng,
      data.destination_name,
      data.destination_lat,
      data.destination_lng,
      data.departure_time || null,
      data.preference || 'Balanced',
      data.selected_route_label || null,
      data.selected_safety_score ?? null,
      now,
      now
    );
    return { id, ...data, created_at: now };
  },

  async listRouteHistory(userId) {
    return db.prepare('SELECT * FROM route_searches WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(userId);
  },

  // === ANALYTICS & FEEDBACK ===
  async getAnalyticsSummary() {
    const totalReports = db.prepare('SELECT COUNT(*) as c FROM safety_reports').get().c;
    const sampleReports = db.prepare('SELECT COUNT(*) as c FROM safety_reports WHERE is_sample = 1').get().c;
    const liveReports = totalReports - sampleReports;

    const statusRows = db.prepare('SELECT status, COUNT(*) as count FROM safety_reports GROUP BY status').all();
    const categoryRows = db.prepare('SELECT category, COUNT(*) as count FROM safety_reports GROUP BY category ORDER BY count DESC').all();
    const areaRows = db.prepare(`
      SELECT COALESCE(NULLIF(area_name, ''), NULLIF(location_name, ''), 'Unspecified Area') as area,
             COUNT(*) as count,
             SUM(CASE WHEN status = 'Verified' THEN 1 ELSE 0 END) as verified_count
      FROM safety_reports
      GROUP BY area
      ORDER BY count DESC
      LIMIT 8
    `).all();
    const recentlyUpdated = db.prepare(`
      SELECT id, category, severity, status, title, location_name, area_name, is_sample, updated_at
      FROM safety_reports
      ORDER BY updated_at DESC
      LIMIT 8
    `).all();
    const totalSearches = db.prepare('SELECT COUNT(*) as c FROM route_searches').get().c;

    const byStatus = { Pending: 0, 'Under Review': 0, Verified: 0, Rejected: 0 };
    for (const r of statusRows) byStatus[r.status] = r.count;

    return {
      totals: {
        totalReports,
        liveReports,
        sampleReports,
        verifiedReports: byStatus.Verified,
        pendingReports: byStatus.Pending,
        underReviewReports: byStatus['Under Review'],
        rejectedReports: byStatus.Rejected,
        totalRouteSearches: totalSearches,
      },
      byStatus: Object.entries(byStatus).map(([name, value]) => ({ name, value })),
      byCategory: categoryRows.map((r) => ({ category: r.category, count: r.count })),
      topAreas: areaRows,
      recentlyUpdated: recentlyUpdated.map((r) => ({ ...r, is_sample: Boolean(r.is_sample) })),
    };
  },

  async createFeedback(userId, { category, rating, message }) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO user_feedback (id, user_id, category, rating, message, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'Open', ?, ?)
    `).run(id, userId || null, category || 'General', rating || null, message, now, now);
    return db.prepare('SELECT * FROM user_feedback WHERE id = ?').get(id);
  },

  async listFeedback() {
    return db.prepare(`
      SELECT uf.id, uf.category, uf.rating, uf.message, uf.status, uf.created_at, uf.updated_at,
             p.full_name as user_name
      FROM user_feedback uf
      LEFT JOIN profiles p ON uf.user_id = p.id
      ORDER BY uf.created_at DESC
    `).all();
  },

  async updateFeedbackStatus(id, status) {
    const now = new Date().toISOString();
    db.prepare('UPDATE user_feedback SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
    return db.prepare('SELECT * FROM user_feedback WHERE id = ?').get(id);
  },
};
