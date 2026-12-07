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
    // Sign-in is email + the family password (signInWithPassword); nothing ever comes back through a link.
    // So tokens in the address bar are ignored: a crafted link can't log anyone in.
    detectSessionInUrl: false,
  },
});

export type Item = Database['public']['Tables']['items']['Row'];
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Claim = Database['public']['Tables']['claims']['Row'];

/** The signed-in member, as the rest of the app sees them. */
export type Me = Pick<Profile, 'id' | 'display_name' | 'is_admin'>;
