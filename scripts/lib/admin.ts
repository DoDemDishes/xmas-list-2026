// Shared helpers for the member scripts. These run on your machine only, with the service role key,
// which bypasses row-level security. Nothing in scripts/ is ever bundled into the site.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { createInterface } from 'node:readline/promises';
import type { Database } from '../../src/database.types.ts';

export type Admin = SupabaseClient<Database>;

/** The service-role client, plus a one-line description of which project it talks to. */
export function adminClient(): { db: Admin; target: string } {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || key.startsWith('your-')) {
    fail(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.\n' +
        '  Local:  copy .env.example to .env and fill it in from `npx supabase status`.\n' +
        '  Hosted: copy .env.hosted.example to .env.hosted and use the :hosted scripts.',
    );
  }
  let host: string;
  try {
    host = new URL(url).host;
  } catch {
    fail(`SUPABASE_URL is not a URL: ${url}`);
  }
  const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  const target = local ? `LOCAL Supabase (${host})` : `HOSTED Supabase (${host})`;
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { db, target };
}

/** Every auth user, keyed by lower-cased email. */
export async function allUsers(db: Admin): Promise<Map<string, User>> {
  const byEmail = new Map<string, User>();
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) fail(`Couldn't list users: ${error.message}`);
    for (const user of data.users) if (user.email) byEmail.set(user.email.toLowerCase(), user);
    if (data.users.length < perPage) break;
  }
  return byEmail;
}

export async function findUserByEmail(db: Admin, email: string): Promise<User | null> {
  return (await allUsers(db)).get(normaliseEmail(email)) ?? null;
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** The positional arguments (no --flags). */
export function positional(): string[] {
  return process.argv.slice(2).filter((a) => !a.startsWith('--'));
}

export function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

export async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [y/N] `);
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

export function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}
