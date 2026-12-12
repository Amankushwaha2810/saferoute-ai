import { createClient } from '@supabase/supabase-js';
import { env, isSupabaseConfigured } from '../config/env.js';

export const supabaseAdmin = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

export const supabaseAnon = isSupabaseConfigured
  ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

function sanitizePublicReport(r) {
  return {
    id: r.id,
    category: r.category,
    severity: r.severity,
    status: r.status,
    title: r.title,
    description: r.description,
    latitude: r.latitude,
    longitude: r.longitude,
    location_name: r.location_name,
    area_name: r.area_name,
    incident_time: r.incident_time,
    flag_count: r.flag_count,
    duplicate_of_id: r.duplicate_of_id,
    is_sample: Boolean(r.is_sample),
    images: r.report_images || [],
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export const supabaseStore = {
  async findUserById(id) {
    const { data, error } = await supabaseAdmin.from('profiles').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data;
  },

  async updateProfile(userId, updates) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update({
        full_name: updates.full_name,
        phone_number: updates.phone_number,
        avatar_url: updates.avatar_url,
        emergency_contact_summary: updates.emergency_contact_summary,
      })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async listUsers() {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, phone_number, role, created_at, updated_at')
      .order('incident_time', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async listPublicReports({ category, status, fromDate, toDate, includeRejected = false } = {}) {
    let q = supabaseAdmin
      .from('safety_reports')
      .select('id, category, severity, status, title, description, latitude, longitude, location_name, area_name, incident_time, flag_count, duplicate_of_id, is_sample, created_at, updated_at, report_images(id, image_url, mime_type, created_at)')
      .order('incident_time', { ascending: false });

    if (!includeRejected) q = q.neq('status', 'Rejected');
    if (category) q = q.eq('category', category);
    if (status) q = q.eq('status', status);
    if (fromDate) q = q.gte('incident_time', fromDate);
    if (toDate) q = q.lte('incident_time', toDate);

    const { data, error } = await q;
    if (error) throw error;
    return (data || []).map(sanitizePublicReport);
  },

  async getReportById(id) {
    const { data, error } = await supabaseAdmin
      .from('safety_reports')
      .select('*, report_images(id, image_url, mime_type, created_at)')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return { ...sanitizePublicReport(data), user_id: data.user_id };
  },

  async listReportsNear(minLat, maxLat, minLng, maxLng) {
    const { data, error } = await supabaseAdmin
      .from('safety_reports')
      .select('id, category, severity, status, title, description, latitude, longitude, location_name, area_name, incident_time, flag_count, duplicate_of_id, is_sample, created_at, updated_at')
      .neq('status', 'Rejected')
      .gte('latitude', minLat)
      .lte('latitude', maxLat)
      .gte('longitude', minLng)
      .lte('longitude', maxLng);
    if (error) throw error;
    return (data || []).map(sanitizePublicReport);
  },

  async findRecentNearbySameCategory({ category, hours = 24 }) {
    const cutoff = new Date(Date.now() - hours * 3600000).toISOString();
    const { data, error } = await supabaseAdmin
      .from('safety_reports')
      .select('*')
      .eq('category', category)
      .neq('status', 'Rejected')
      .gte('created_at', cutoff);
    if (error) throw error;
    return data || [];
  },

  async createReport(payload) {
    const { data, error } = await supabaseAdmin
      .from('safety_reports')
      .insert({
        user_id: payload.user_id,
        category: payload.category,
        severity: payload.severity,
        status: 'Pending',
        title: payload.title || payload.category,
        description: payload.description,
        latitude: payload.latitude,
        longitude: payload.longitude,
        location_name: payload.location_name || null,
        area_name: payload.area_name || null,
        incident_time: payload.incident_time || new Date().toISOString(),
        gps_captured_with_consent: Boolean(payload.gps_captured_with_consent),
        duplicate_of_id: payload.duplicate_of_id || null,
        is_sample: false,
      })
      .select()
      .single();
    if (error) throw error;

    if (payload.image_url) {
      await supabaseAdmin.from('report_images').insert({
        report_id: data.id,
        image_url: payload.image_url,
        mime_type: payload.mime_type || 'image/jpeg',
      });
    }
    return this.getReportById(data.id);
  },

  async flagReport(id) {
    const existing = await this.getReportById(id);
    if (!existing) return null;
    const { data, error } = await supabaseAdmin
      .from('safety_reports')
      .update({ flag_count: (existing.flag_count || 0) + 1 })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return sanitizePublicReport(data);
  },

  async moderateReport({ reportId, moderatorId, newStatus, notes, duplicateOfId }) {
    const existing = await this.getReportById(reportId);
    if (!existing) return null;

    const { data, error } = await supabaseAdmin
      .from('safety_reports')
      .update({
        status: newStatus,
        ...(duplicateOfId ? { duplicate_of_id: duplicateOfId } : {}),
      })
      .eq('id', reportId)
      .select()
      .single();
    if (error) throw error;

    await supabaseAdmin.from('report_verifications').insert({
      report_id: reportId,
      moderator_id: moderatorId,
      previous_status: existing.status,
      new_status: newStatus,
      notes: notes || null,
    });

    return sanitizePublicReport(data);
  },

  async listReportVerifications(reportId) {
    const { data, error } = await supabaseAdmin
      .from('report_verifications')
      .select('*, profiles(full_name)')
      .eq('report_id', reportId)
      .order('incident_time', { ascending: false });
    if (error) throw error;
    return (data || []).map((r) => ({ ...r, moderator_name: r.profiles?.full_name || 'Moderator' }));
  },

  async listEmergencyContacts(userId) {
    const { data, error } = await supabaseAdmin
      .from('emergency_contacts')
      .select('*')
      .eq('user_id', userId)
      .order('is_primary', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async createEmergencyContact(userId, payload) {
    const { data, error } = await supabaseAdmin
      .from('emergency_contacts')
      .insert({ user_id: userId, ...payload })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteEmergencyContact(userId, id) {
    const { error } = await supabaseAdmin.from('emergency_contacts').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;
    return true;
  },

  async listTrustedContacts(userId) {
    const { data, error } = await supabaseAdmin.from('trusted_contacts').select('*').eq('user_id', userId);
    if (error) throw error;
    return data || [];
  },

  async createTrustedContact(userId, payload) {
    const { data, error } = await supabaseAdmin
      .from('trusted_contacts')
      .insert({ user_id: userId, ...payload })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async toggleTrustedContactShare(userId, id, enabled) {
    const { data, error } = await supabaseAdmin
      .from('trusted_contacts')
      .update({ share_location_enabled: enabled })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteTrustedContact(userId, id) {
    const { error } = await supabaseAdmin.from('trusted_contacts').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;
    return true;
  },

  async listSavedLocations(userId) {
    const { data, error } = await supabaseAdmin
      .from('saved_locations')
      .select('*')
      .eq('user_id', userId)
      .order('incident_time', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async createSavedLocation(userId, payload) {
    const { data, error } = await supabaseAdmin
      .from('saved_locations')
      .insert({ user_id: userId, ...payload })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteSavedLocation(userId, id) {
    const { error } = await supabaseAdmin.from('saved_locations').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;
    return true;
  },

  async logRouteSearch(payload) {
    const { data, error } = await supabaseAdmin.from('route_searches').insert(payload).select().single();
    if (error) throw error;
    return data;
  },

  async listRouteHistory(userId) {
    const { data, error } = await supabaseAdmin
      .from('route_searches')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw error;
    return data || [];
  },

  async getAnalyticsSummary() {
    const { data: reports, error } = await supabaseAdmin
      .from('safety_reports')
      .select('id, category, severity, status, title, location_name, area_name, is_sample, updated_at')
      .order('updated_at', { ascending: false });
    if (error) throw error;

    const { count: searchCount } = await supabaseAdmin.from('route_searches').select('*', { count: 'exact', head: true });

    const list = reports || [];
    const byStatus = { Pending: 0, 'Under Review': 0, Verified: 0, Rejected: 0 };
    const catMap = {};
    const areaMap = {};
    let sampleReports = 0;

    for (const r of list) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      catMap[r.category] = (catMap[r.category] || 0) + 1;
      if (r.is_sample) sampleReports++;
      const area = r.area_name || r.location_name || 'Unspecified Area';
      if (!areaMap[area]) areaMap[area] = { area, count: 0, verified_count: 0 };
      areaMap[area].count += 1;
      if (r.status === 'Verified') areaMap[area].verified_count += 1;
    }

    return {
      totals: {
        totalReports: list.length,
        liveReports: list.length - sampleReports,
        sampleReports,
        verifiedReports: byStatus.Verified,
        pendingReports: byStatus.Pending,
        underReviewReports: byStatus['Under Review'],
        rejectedReports: byStatus.Rejected,
        totalRouteSearches: searchCount || 0,
      },
      byStatus: Object.entries(byStatus).map(([name, value]) => ({ name, value })),
      byCategory: Object.entries(catMap)
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
      topAreas: Object.values(areaMap)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      recentlyUpdated: list.slice(0, 8),
    };
  },

  async createFeedback(userId, payload) {
    const { data, error } = await supabaseAdmin
      .from('user_feedback')
      .insert({ user_id: userId, ...payload })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async listFeedback() {
    const { data, error } = await supabaseAdmin
      .from('user_feedback')
      .select('*, profiles(full_name)')
      .order('incident_time', { ascending: false });
    if (error) throw error;
    return (data || []).map((f) => ({ ...f, user_name: f.profiles?.full_name || 'Anonymous' }));
  },

  async updateFeedbackStatus(id, status) {
    const { data, error } = await supabaseAdmin
      .from('user_feedback')
      .update({ status })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },
};
