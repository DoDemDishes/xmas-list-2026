// Fails the build if anything that bypasses row-level security ended up in dist/.
//
//   node --env-file-if-exists=.env scripts/check-secrets.mjs
//
// Checks every file in dist/ for:
//   - new-style secret keys (sb_secret_ followed by a key body; supabase-js itself
//     contains the bare prefix in its key-format check, which is fine)
//   - any JWT whose payload role is not "anon" (e.g. a legacy service_role key)
//   - the literal value of SUPABASE_SERVICE_ROLE_KEY, when it is set in the environment
//   - the variable name SUPABASE_SERVICE_ROLE_KEY (frontend code should never reference it)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

function jwtRole(token) {
  try {
    const payload = token.split('.')[1];
    const json = Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json).role ?? null;
  } catch {
    return null;
  }
}

let files;
try {
  files = [...walk(DIST)];
} catch {
  console.error('check-secrets: dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const realServiceKey = serviceKey && !serviceKey.startsWith('your-') ? serviceKey : null;
const problems = [];

for (const file of files) {
  const text = readFileSync(file, 'latin1');
  const where = relative(process.cwd(), file);

  if (/sb_secret_[A-Za-z0-9_-]{16,}/.test(text)) problems.push(`${where}: contains an sb_secret_ key`);
  if (text.includes('SUPABASE_SERVICE_ROLE_KEY')) problems.push(`${where}: references SUPABASE_SERVICE_ROLE_KEY`);
  if (realServiceKey && text.includes(realServiceKey)) problems.push(`${where}: contains the service role key value`);

  for (const [token] of text.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g)) {
    const role = jwtRole(token);
    if (role !== 'anon') problems.push(`${where}: contains a JWT with role "${role}"`);
  }
}

if (problems.length) {
  console.error('check-secrets: FAILED\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`check-secrets: OK (${files.length} files in dist/ scanned)`);
