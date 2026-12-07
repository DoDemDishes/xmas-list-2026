// Add family members from a JSON file: [{ "email": "...", "name": "..." }, ...]
//
//   npm run members:add                       # reads family.json, against local Supabase (.env)
//   npm run members:add:hosted                # reads family.json, against the hosted project (.env.hosted)
//   npm run members:add -- other-file.json    # a different file
//
// Everyone gets the family password (FAMILY_PASSWORD, made by `npm run password -- --new`) and logs in with
// their email address and that password. No email is sent to anyone.
// Running it again is safe, and it is also how the password changes: people already on the list are given
// the current FAMILY_PASSWORD (and their profile restored if it went missing); nobody is added twice.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalisePassword } from '../src/password.ts';
import { adminClient, allUsers, fail, isEmail, normaliseEmail, positional } from './lib/admin.ts';

type Entry = { email: string; name: string };

function readFamily(path: string): Entry[] {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch {
    fail(`Can't read ${path}. Copy family.example.json to family.json and fill it in.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    fail(`${path} is not valid JSON: ${(error as Error).message}`);
  }
  if (!Array.isArray(parsed)) fail(`${path} must be a JSON array of { "email", "name" } objects.`);

  const seen = new Set<string>();
  const entries: Entry[] = [];
  const problems: string[] = [];
  parsed.forEach((item: unknown, i: number) => {
    const row = item as Partial<Record<'email' | 'name', unknown>> | null;
    const email = typeof row?.email === 'string' ? normaliseEmail(row.email) : '';
    const name = typeof row?.name === 'string' ? row.name.trim() : '';
    if (!isEmail(email)) problems.push(`entry ${i + 1}: missing or invalid "email"`);
    else if (!name || name.length > 50) problems.push(`entry ${i + 1}: "name" must be 1-50 characters`);
    else if (seen.has(email)) problems.push(`entry ${i + 1}: the same email appears twice`);
    else {
      seen.add(email);
      entries.push({ email, name });
    }
  });
  if (problems.length) fail(`${path} has problems (nothing was added):\n  ${problems.join('\n  ')}`);
  if (!entries.length) fail(`${path} is empty.`);
  return entries;
}

function familyPassword(): string {
  const password = normalisePassword(process.env.FAMILY_PASSWORD ?? '');
  if (!password) fail('FAMILY_PASSWORD is not set. Make one with:  npm run password -- --new');
  if (password.length < 12) fail('FAMILY_PASSWORD must be at least 12 characters (npm run password -- --new makes a good one).');
  return password;
}

const file = resolve(positional()[0] ?? 'family.json');
const family = readFamily(file);
const password = familyPassword();
const { db, target } = adminClient();
console.log(`Adding ${family.length} ${family.length === 1 ? 'person' : 'people'} to ${target}\n`);

const existing = await allUsers(db);
let created = 0;
let skipped = 0;
let restored = 0;
let failed = 0;

for (const person of family) {
  const user = existing.get(person.email);
  if (user) {
    // Already an auth user: give them the current family password, and make sure they still have a profile
    // (that's what membership means).
    const { error: passwordError } = await db.auth.admin.updateUserById(user.id, { password });
    if (passwordError) {
      console.log(`  ! ${person.name}: couldn't set the family password (${passwordError.message})`);
      failed++;
      continue;
    }
    const { data: profile, error } = await db.from('profiles').select('id').eq('id', user.id).maybeSingle();
    if (error) {
      console.log(`  ! ${person.name}: couldn't check their profile (${error.message})`);
      failed++;
    } else if (profile) {
      console.log(`  = ${person.name} is already on the list`);
      skipped++;
    } else {
      const { error: insertError } = await db.from('profiles').insert({ id: user.id, display_name: person.name });
      if (insertError) {
        console.log(`  ! ${person.name}: couldn't restore their profile (${insertError.message})`);
        failed++;
      } else {
        console.log(`  + ${person.name} (account existed, profile restored)`);
        restored++;
      }
    }
    continue;
  }

  const { error } = await db.auth.admin.createUser({
    email: person.email,
    password,
    email_confirm: true,
    user_metadata: { display_name: person.name },
  });
  if (!error) {
    console.log(`  + ${person.name}`);
    created++;
  } else {
    console.log(`  ! ${person.name}: ${error.message}`);
    failed++;
  }
}

console.log(`\nAdded ${created}, already there ${skipped}${restored ? `, restored ${restored}` : ''}${failed ? `, FAILED ${failed}` : ''}.`);
console.log('Everyone listed now has the current family password (see it with: npm run password).');
console.log('Nobody was emailed. Send them the link, the password, and the email address they should use.');
process.exit(failed ? 1 : 0);
