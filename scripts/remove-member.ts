// Remove a family member and everything they own: their profile, their ideas, and their claims.
// Claims other people made on their ideas go too.
//
//   npm run members:remove -- someone@example.com          # asks before deleting
//   npm run members:remove -- someone@example.com --yes    # no question
//   npm run members:remove:hosted -- someone@example.com   # against the hosted project
import { adminClient, confirm, fail, findUserByEmail, flag, isEmail, normaliseEmail, positional } from './lib/admin.ts';

const email = normaliseEmail(positional()[0] ?? '');
if (!isEmail(email)) fail('Usage: npm run members:remove -- <email> [--yes]');

const { db, target } = adminClient();
const user = await findUserByEmail(db, email);
if (!user) fail(`Nobody with that email is on ${target}.`);

const { data: profile } = await db.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
const { count } = await db.from('items').select('id', { count: 'exact', head: true }).eq('owner_id', user.id);
const name = profile?.display_name ?? '(no profile)';
console.log(`${target}\nAbout to remove ${name} <${email}> and their ${count ?? 0} idea(s). This can't be undone.`);

if (!flag('yes') && !(await confirm('Remove them?'))) {
  console.log('Nothing removed.');
  process.exit(0);
}

const { error } = await db.auth.admin.deleteUser(user.id);
if (error) fail(`Couldn't remove them: ${error.message}`);
console.log(`Removed ${name}.`);
