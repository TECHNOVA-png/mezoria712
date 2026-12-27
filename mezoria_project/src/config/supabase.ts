import { createClient } from '@supabase/supabase-js';

// MÉZORIA currently uses one production Supabase project. These browser values
// are intentionally public (publishable key only), so a missing or mistyped
// Netlify environment variable cannot silently point the live site elsewhere.
// Never place privileged server credentials or Supabase secret keys in this file.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://fwnhmhxwraxaitsiehtf.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_yh5--X8b9N6NSJX7yDDJ3w_kaOWD9yc';

export const isSupabaseConfigured = true;
export const supabaseProjectUrl = url;
export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
