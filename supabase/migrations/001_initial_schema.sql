-- SafeRoute AI - Supabase PostgreSQL + PostGIS Initial Schema
-- Run this migration in your Supabase SQL Editor

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- Generic updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  phone_number TEXT,
  avatar_url TEXT,
  emergency_contact_summary TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on Supabase signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone_number, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    NEW.raw_user_meta_data->>'phone_number',
    'user'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. EMERGENCY CONTACTS
CREATE TABLE IF NOT EXISTS public.emergency_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_user ON public.emergency_contacts(user_id);
CREATE TRIGGER trg_emergency_contacts_updated_at
  BEFORE UPDATE ON public.emergency_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. TRUSTED CONTACTS (for optional live location / trip sharing)
CREATE TABLE IF NOT EXISTS public.trusted_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  share_location_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trusted_contacts_user ON public.trusted_contacts(user_id);
CREATE TRIGGER trg_trusted_contacts_updated_at
  BEFORE UPDATE ON public.trusted_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. SAFETY REPORTS
CREATE TABLE IF NOT EXISTS public.safety_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN (
    'Poor street lighting',
    'Harassment or threatening behaviour',
    'Isolated road',
    'Road obstruction',
    'Suspicious activity',
    'Road damage',
    'Other safety concern'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Under Review', 'Verified', 'Rejected')),
  title TEXT,
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_geog GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  location_name TEXT,
  area_name TEXT,
  incident_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  gps_captured_with_consent BOOLEAN NOT NULL DEFAULT FALSE,
  flag_count INTEGER NOT NULL DEFAULT 0,
  duplicate_of_id UUID REFERENCES public.safety_reports(id) ON DELETE SET NULL,
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_safety_reports_geog ON public.safety_reports USING GIST(location_geog);
CREATE INDEX IF NOT EXISTS idx_safety_reports_status ON public.safety_reports(status);
CREATE INDEX IF NOT EXISTS idx_safety_reports_category ON public.safety_reports(category);
CREATE INDEX IF NOT EXISTS idx_safety_reports_incident_time ON public.safety_reports(incident_time DESC);
CREATE INDEX IF NOT EXISTS idx_safety_reports_user ON public.safety_reports(user_id);

CREATE TRIGGER trg_safety_reports_updated_at
  BEFORE UPDATE ON public.safety_reports
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Public sanitized view (never exposes reporter user_id or PII)
CREATE OR REPLACE VIEW public.public_safety_reports AS
SELECT
  id,
  category,
  severity,
  status,
  title,
  description,
  latitude,
  longitude,
  location_name,
  area_name,
  incident_time,
  flag_count,
  duplicate_of_id,
  is_sample,
  created_at,
  updated_at
FROM public.safety_reports
WHERE status <> 'Rejected';

-- 5. REPORT IMAGES
CREATE TABLE IF NOT EXISTS public.report_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.safety_reports(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  mime_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_images_report ON public.report_images(report_id);
CREATE TRIGGER trg_report_images_updated_at
  BEFORE UPDATE ON public.report_images
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6. REPORT VERIFICATIONS (Moderation audit trail)
CREATE TABLE IF NOT EXISTS public.report_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.safety_reports(id) ON DELETE CASCADE,
  moderator_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL CHECK (new_status IN ('Pending', 'Under Review', 'Verified', 'Rejected')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_verifications_report ON public.report_verifications(report_id);
CREATE TRIGGER trg_report_verifications_updated_at
  BEFORE UPDATE ON public.report_verifications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. ROUTE SEARCHES
CREATE TABLE IF NOT EXISTS public.route_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  origin_name TEXT NOT NULL,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  destination_name TEXT NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL,
  destination_lng DOUBLE PRECISION NOT NULL,
  departure_time TIMESTAMPTZ,
  preference TEXT NOT NULL DEFAULT 'Balanced' CHECK (preference IN ('Safety First', 'Balanced', 'Time Saving')),
  selected_route_label TEXT,
  selected_safety_score NUMERIC(5,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_route_searches_user ON public.route_searches(user_id);
CREATE INDEX IF NOT EXISTS idx_route_searches_created ON public.route_searches(created_at DESC);
CREATE TRIGGER trg_route_searches_updated_at
  BEFORE UPDATE ON public.route_searches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 8. SAVED LOCATIONS
CREATE TABLE IF NOT EXISTS public.saved_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  address TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_geog GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  category TEXT DEFAULT 'Other',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_locations_user ON public.saved_locations(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_locations_geog ON public.saved_locations USING GIST(location_geog);
CREATE TRIGGER trg_saved_locations_updated_at
  BEFORE UPDATE ON public.saved_locations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 9. USER FEEDBACK (for admin monitoring)
CREATE TABLE IF NOT EXISTS public.user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'General',
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Reviewed', 'Resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_feedback_updated_at
  BEFORE UPDATE ON public.user_feedback
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;

-- Helper to check admin/moderator role safely
CREATE OR REPLACE FUNCTION public.is_admin_or_mod()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'moderator')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Profiles policies
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin_or_mod());

CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Emergency Contacts policies
CREATE POLICY "Users manage own emergency contacts" ON public.emergency_contacts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Trusted Contacts policies
CREATE POLICY "Users manage own trusted contacts" ON public.trusted_contacts
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Saved Locations policies
CREATE POLICY "Users manage own saved locations" ON public.saved_locations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Route Searches policies
CREATE POLICY "Users manage own route searches" ON public.route_searches
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Safety Reports policies
-- Note: Direct SELECT on safety_reports is restricted to owner or admin/moderator;
-- Public map queries should read from public_safety_reports view or backend API which strips user_id.
CREATE POLICY "Users read own reports or admin reads all" ON public.safety_reports
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin_or_mod());

CREATE POLICY "Authenticated users insert own reports" ON public.safety_reports
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own pending reports or admin moderates" ON public.safety_reports
  FOR UPDATE USING (
    (auth.uid() = user_id AND status = 'Pending') OR public.is_admin_or_mod()
  );

CREATE POLICY "Users delete own pending reports or admin deletes" ON public.safety_reports
  FOR DELETE USING (
    (auth.uid() = user_id AND status = 'Pending') OR public.is_admin_or_mod()
  );

-- Report Images policies
CREATE POLICY "Read images for non-rejected reports" ON public.report_images
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.safety_reports r
      WHERE r.id = report_id AND (r.status <> 'Rejected' OR r.user_id = auth.uid() OR public.is_admin_or_mod())
    )
  );

CREATE POLICY "Users insert images for own reports" ON public.report_images
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.safety_reports r
      WHERE r.id = report_id AND r.user_id = auth.uid()
    )
  );

-- Report Verifications policies
CREATE POLICY "Moderators manage verifications" ON public.report_verifications
  FOR ALL USING (public.is_admin_or_mod()) WITH CHECK (public.is_admin_or_mod());

-- User Feedback policies
CREATE POLICY "Users insert own feedback" ON public.user_feedback
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users view own feedback or admin views all" ON public.user_feedback
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin_or_mod());

CREATE POLICY "Admins update feedback" ON public.user_feedback
  FOR UPDATE USING (public.is_admin_or_mod());
