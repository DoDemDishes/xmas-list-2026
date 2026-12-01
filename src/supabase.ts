import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

// Only the public (anon / publishable) key ever reaches the browser. Every
// permission is enforced by row-level security in the database, not here.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY must be set (see .env.example).',
  );
}

export const supabase = createClient<Database>(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // We log in with a typed 6-digit code only. Never read tokens from the URL,
    // so a crafted link can't log anyone in or out.
    detectSessionInUrl: false,
  },
});

export type Item = Database['public']['Tables']['items']['Row'];
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Claim = Database['public']['Tables']['claims']['Row'];

/** The signed-in member, as the rest of the app sees them. */
export type Me = Pick<Profile, 'id' | 'display_name' | 'is_admin'>;
