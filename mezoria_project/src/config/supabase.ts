import { createClient } from '@supabase/supabase-js';

// These are public browser credentials for this MÉZORIA project. Never put a
// Supabase service_role or secret key in frontend code.
const DEFAULT_SUPABASE_URL = 'https://fwnhmhxwraxaitsiehtf.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_yh5--X8b9N6NSJX7yDDJ3w_kaOWD9yc';

const configuredUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const configuredKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim();
const url = configuredUrl || DEFAULT_SUPABASE_URL;
const key = configuredKey || DEFAULT_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(url && key);
export const supabase = isSupabaseConfigured
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
