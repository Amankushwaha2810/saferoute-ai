# SafeRoute AI – Intelligent Night Travel Safety & Navigation Platform

> **"Your Journey. Your Safety. Your Peace of Mind."**

SafeRoute AI is a full-stack geospatial safety & navigation web application that evaluates routes across street lighting tags, public activity indicators, verified community safety reports, road accessibility, and nearby public facilities.

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, Leaflet, OpenStreetMap tiles, Lucide React, Recharts, `@supabase/supabase-js`
- **Backend:** Node.js, Express.js, Zod validation, Helmet, Rate Limiting, `@supabase/supabase-js` (with Node 24 built-in `node:sqlite` fallback when Supabase credentials are unconfigured)
- **Database:** Supabase PostgreSQL + PostGIS + Row Level Security (`supabase/migrations/001_initial_schema.sql`)
- **Geospatial APIs:** OpenStreetMap Nominatim (geocoding), OSRM (multi-route generation & turn-by-turn steps), OpenStreetMap Overpass API (live street lighting, transit/amenities, police/hospital facilities), Browser Geolocation API

## Safety Scoring Weights

1. **Street Lighting — 30%** (OSM `lit` & `street_lamp` tags + poor-lighting reports)
2. **Community Safety Reports — 30%** (Verified vs pending/under-review corridor reports)
3. **Public Activity Indicators — 20%** (Transit stops & public amenities — explicitly noted as indicators only)
4. **Road Accessibility — 10%** (OSRM network + sidewalk tags + road damage/obstruction reports)
5. **Public Facilities — 10%** (Police stations, hospitals, clinics)

Missing data is never fabricated or treated as evidence of safety or danger; confidence levels and data limitations are displayed transparently.

## Quick Start

### 1. Configure Environment Variables (Optional for Local SQLite Mode)
- Copy `.env.example` values into `backend/.env` and `frontend/.env`.
- To connect **Supabase**, run `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env` and `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` in `frontend/.env`.
- If Supabase variables are left empty, the backend runs in **Local Dev Mode** using `node:sqlite` (`backend/data/saferoute.db`).

### 2. Run Backend & Frontend
```bash
# Terminal 1 - Backend (http://localhost:5000)
cd backend
npm install
npm run dev

# Terminal 2 - Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

### Local Dev Demo Accounts (SQLite mode only)
- **Traveler:** `demo@saferoute.local` / `Traveler@1234`
- **Admin / Moderator:** `admin@saferoute.local` / `Admin@1234`
