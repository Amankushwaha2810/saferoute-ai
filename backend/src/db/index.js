import { isSupabaseConfigured } from '../config/env.js';
import { sqliteStore } from './sqliteStore.js';
import { supabaseStore } from './supabaseStore.js';

export const dbStore = isSupabaseConfigured ? supabaseStore : sqliteStore;
export const storageMode = isSupabaseConfigured ? 'supabase' : 'local_sqlite';
