// Make a family member an admin (can delete anyone's idea), or take it away again.
// is_admin can't be changed from the browser; only this script, with the service role key, can.
//
//   npm run members:admin -- someone@example.com             # grant
//   npm run members:admin -- someone@example.com --revoke    # revoke
//   npm run members:admin:hosted -- someone@example.com      # against the hosted project
import { adminClient, fail, findUserByEmail, flag, isEmail, normaliseEmail, positional } from './lib/admin.ts';

const email = normaliseEmail(positional()[0] ?? '');
if (!isEmail(email)) fail('Usage: npm run members:admin -- <email> [--revoke]');
const makeAdmin = !flag('revoke');

const { db, target } = adminClient();
const user = await findUserByEmail(db, email);
if (!user) fail(`Nobody with that email is on ${target}. Add them with members:add first.`);

const { data, error } = await db
  .from('profiles')
  .update({ is_admin: makeAdmin })
  .eq('id', user.id)
  .select('display_name, is_admin')
  .maybeSingle();
if (error) fail(`Couldn't update them: ${error.message}`);
if (!data) fail(`${email} has an account but no profile. Run members:add to restore it.`);
console.log(`${target}\n${data.display_name} is ${data.is_admin ? 'now an admin' : 'no longer an admin'}.`);
