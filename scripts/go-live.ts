// One-time setup of the hosted Supabase project and GitHub Pages. Run it yourself:
//
//   npx supabase login          # once, opens the browser
//   npm run go-live             # reads .env.hosted
//
// What it does, stopping at the first problem:
//   1. checks .env.hosted is complete and that the browser key really is the public one
//   2. finds the project in your Supabase account and checks it is in an EU region
//   3. checks the project's database is empty (or already ours), so nothing of yours is overwritten
//   4. writes the project ref into supabase/config.jsonc (the ref is public: it's in the site's URL)
//   5. links the project, then `supabase db push` and `supabase config push` (both show you what they'll
//      change and ask first), then checks the live auth settings: email + password on, sign-ups off
//   6. sets the two GitHub secrets, makes sure Pages is on, and starts the deploy workflow
//
// Flags: --allow-non-eu (skip the region stop), --force (skip the empty-database stop).
// Running it again is safe: every step is idempotent.
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fail, flag } from './lib/admin.ts';

const REPO = 'DoDemDishes/xmas-list-2026';
const SITE = 'https://dodemdishes.github.io/xmas-list-2026/';
const CONFIG = 'supabase/config.jsonc';
const PLACEHOLDER_REF = 'yourprojectrefgoeshe';
const OUR_TABLES = new Set(['profiles', 'items', 'claims']);
// Made by Supabase itself when "automatically enable RLS" is ticked for a new project: an event trigger
// that switches on row-level security for every new table in public. Harmless, and on our side.
const SUPABASE_DEFAULTS = new Set(['rls_auto_enable']);

function step(title: string): void {
  console.log(`\n== ${title}`);
}

function run(cmd: string, args: string[], opts: SpawnSyncOptions = {}): { ok: boolean; out: string } {
  const result = spawnSync(cmd, args, { encoding: 'utf8', env: process.env, ...opts });
  if (result.error) return { ok: false, out: String(result.error) };
  return { ok: result.status === 0, out: `${result.stdout ?? ''}` };
}

/** Run with the terminal attached, so you see the output and answer any prompt. */
function interactive(cmd: string, args: string[]): void {
  const { ok } = run(cmd, args, { stdio: 'inherit' });
  if (!ok) fail(`\`${cmd} ${args.join(' ')}\` failed. Fix the problem above and run npm run go-live again.`);
}

function jwtRole(token: string): string | null {
  try {
    const payload = token.split('.')[1] ?? '';
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role ?? null;
  } catch {
    return null;
  }
}

// ---- 1. .env.hosted ---------------------------------------------------------------------------------------
step('Checking .env.hosted');
const env = (name: string): string => {
  const value = process.env[name]?.trim() ?? '';
  if (!value || value.startsWith('your-') || value.startsWith('your.')) {
    fail(`${name} is missing in .env.hosted (copy .env.hosted.example and fill it in).`);
  }
  return value;
};
const ref = env('SUPABASE_PROJECT_REF');
if (!/^[a-z]{20}$/.test(ref)) fail('SUPABASE_PROJECT_REF should be 20 lowercase letters (Project Settings -> General).');
const url = env('SUPABASE_URL').replace(/\/+$/, '');
if (url !== `https://${ref}.supabase.co`) fail(`SUPABASE_URL should be https://${ref}.supabase.co`);
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
const publicKey = env('VITE_SUPABASE_ANON_KEY');
if (publicKey.startsWith('sb_secret_') || (publicKey.startsWith('eyJ') && jwtRole(publicKey) !== 'anon')) {
  fail('VITE_SUPABASE_ANON_KEY must be the anon / publishable key. It goes into the public site; never the secret key.');
}
if (publicKey === serviceKey) fail('VITE_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are the same key.');
env('SUPABASE_DB_PASSWORD');
if (!process.env.FAMILY_PASSWORD?.trim()) fail('There is no family password yet. Make one with:  npm run password -- --new');
console.log('   ok');

// ---- 2. The project and its region ------------------------------------------------------------------------
step('Finding the project in your Supabase account');
const projects = run('npx', ['supabase', 'projects', 'list', '-o', 'json']);
if (!projects.ok) fail('Not logged in to Supabase. Run `npx supabase login` first, then npm run go-live again.');
type Project = { id?: string; ref?: string; name?: string; region?: string };
let list: Project[] = [];
try {
  list = JSON.parse(projects.out.slice(projects.out.indexOf('[')));
} catch {
  fail(`Couldn't read the project list:\n${projects.out}`);
}
const project = list.find((p) => p.ref === ref || p.id === ref);
if (!project) fail(`Project ${ref} isn't in the Supabase account you're logged in to.`);
console.log(`   ${project.name ?? ref}, region ${project.region ?? 'unknown'}`);
if (!project.region?.startsWith('eu-') && !flag('allow-non-eu')) {
  fail(
    `The project is in ${project.region ?? 'an unknown region'}, not an EU region. The family's data should stay in the EU (GDPR).\n` +
      'Create the project in an EU region (e.g. eu-central-1, Frankfurt), or rerun with --allow-non-eu if you have decided otherwise.',
  );
}

// ---- 3. Is the database empty? ----------------------------------------------------------------------------
step("Checking the project's database is empty");
const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: serviceKey, Accept: 'application/openapi+json' } });
if (!res.ok && !flag('force')) {
  fail(
    `Couldn't read the schema at ${url}/rest/v1/ (HTTP ${res.status}). Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.\n` +
      "If they're right, look in the dashboard's Table Editor: if the public schema is empty, rerun with --force.",
  );
}
const spec = (res.ok ? await res.json() : {}) as { paths?: Record<string, unknown> };
const exposed = Object.keys(spec.paths ?? {})
  .filter((p) => p !== '/')
  .map((p) => p.replace(/^\/(rpc\/)?/, ''));
const foreign = exposed.filter((name) => !OUR_TABLES.has(name) && !SUPABASE_DEFAULTS.has(name));
if (foreign.length && !flag('force')) {
  fail(
    `The project already has things in its public schema: ${foreign.join(', ')}.\n` +
      'Use a fresh project for the wishlist, or rerun with --force if you are sure the migration should go on top.',
  );
}
const ours = exposed.filter((name) => OUR_TABLES.has(name));
console.log(ours.length ? `   already has our tables (${ours.join(', ')}); db push will only add what's missing` : '   empty');

// ---- 4. The ref in config.jsonc ---------------------------------------------------------------------------
step(`Pointing ${CONFIG} at the project`);
const config = readFileSync(CONFIG, 'utf8');
const current = /"remotes":\s*{\s*"production":\s*{\s*"project_id":\s*"([a-z]+)"/.exec(config)?.[1];
if (current === PLACEHOLDER_REF) {
  writeFileSync(CONFIG, config.replace(`"project_id": "${PLACEHOLDER_REF}"`, `"project_id": "${ref}"`));
  console.log(`   set remotes.production.project_id = ${ref} (commit this change; the ref isn't secret)`);
} else if (current === ref) {
  console.log('   already set');
} else {
  fail(`${CONFIG} has remotes.production.project_id = ${current ?? '(missing)'}, not ${ref}. Fix it by hand.`);
}

// ---- 5. Link, migrate, configure --------------------------------------------------------------------------
step('Linking the project');
interactive('npx', ['supabase', 'link', '--project-ref', ref]);

step('Applying the database migrations (review and confirm)');
interactive('npx', ['supabase', 'db', 'push', '--linked']);

step('Pushing the auth settings: email + password sign-in, no sign-ups (review and confirm)');
interactive('npx', ['supabase', 'config', 'push']);

step('Checking the live auth settings');
// Supabase restarts its auth server after a config push, so for a little while it still reports the old
// settings (or doesn't answer). Keep asking for up to two minutes before calling it wrong.
type AuthSettings = { disable_signup?: boolean; external?: Record<string, boolean> };
let wrong: string[] = [];
let lastStatus = 0;
for (let attempt = 0; attempt < 40; attempt++) {
  if (attempt) await new Promise((done) => setTimeout(done, 3000));
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publicKey } }).catch(() => null);
  lastStatus = res?.status ?? 0;
  if (!res?.ok) {
    wrong = ['the settings page isn\'t answering'];
    continue;
  }
  const settings = (await res.json()) as AuthSettings;
  wrong = [
    settings.external?.email !== true && 'email sign-in is off',
    settings.disable_signup !== true && 'sign-ups are allowed',
  ].filter((problem): problem is string => Boolean(problem));
  if (!wrong.length) break;
  if (attempt === 0) console.log('   waiting for Supabase to pick up the new settings…');
}
if (lastStatus === 401 || lastStatus === 403) {
  fail(`Couldn't read ${url}/auth/v1/settings (HTTP ${lastStatus}). Is VITE_SUPABASE_ANON_KEY right?`);
}
if (wrong.length) {
  fail(
    `The hosted project's auth settings aren't right yet: ${wrong.join(', ')}.\n` +
      'Run npm run go-live again and accept the config push, or fix it in the dashboard: Authentication -> ' +
      'Sign In / Providers (Email on, "Allow new users to sign up" off).',
  );
}
console.log('   email + password on, sign-ups off');

// ---- 6. GitHub ---------------------------------------------------------------------------------------------
// The repo belongs to DoDemDishes. Use that gh login even when another account (e.g. a work one) is the
// active one, without switching it: GH_TOKEN applies to the gh commands below only.
const token = run('gh', ['auth', 'token', '--user', 'DoDemDishes']);
if (!token.ok || !token.out.trim()) fail('gh isn\'t logged in to the DoDemDishes account. Run: gh auth login (and pick DoDemDishes).');
process.env.GH_TOKEN = token.out.trim();

step('Setting the GitHub secrets for the build');
for (const [name, value] of [
  ['VITE_SUPABASE_URL', url],
  ['VITE_SUPABASE_ANON_KEY', publicKey],
] as const) {
  const set = run('gh', ['secret', 'set', name, '-R', REPO], { input: value });
  if (!set.ok) fail(`Couldn't set ${name} on ${REPO}. Check gh auth status shows the DoDemDishes account.`);
  console.log(`   ${name} set`);
}

step('Making sure GitHub Pages deploys from Actions');
if (!run('gh', ['api', `repos/${REPO}/pages`]).ok) {
  const enable = run('gh', ['api', '-X', 'POST', `repos/${REPO}/pages`, '-f', 'build_type=workflow']);
  if (!enable.ok) fail('Couldn\'t enable Pages. Turn it on in the repo: Settings -> Pages -> Source: GitHub Actions.');
  console.log('   enabled');
} else {
  run('gh', ['api', '-X', 'PUT', `repos/${REPO}/pages`, '-f', 'build_type=workflow']);
  console.log('   already on');
}

step('Starting the deploy');
interactive('gh', ['workflow', 'run', 'deploy.yml', '-R', REPO]);

console.log(`
Done. The site will be at ${SITE} in a minute or two (watch it: gh run watch -R ${REPO}).

Still to do, in this order:
  1. Commit the project ref the script wrote into ${CONFIG}.
  2. Put everyone's email address and name in family.json (copy family.example.json).
  3. Add the family:      npm run members:add:hosted
  4. Make yourself admin: npm run members:admin:hosted -- you@example.com
  5. See the password:    npm run password
     Send everyone the link and the password; they log in with their own email address.`);
