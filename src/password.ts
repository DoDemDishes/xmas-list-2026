// The family password: everyone logs in with their own email address and the same password.
//
// People type a pass-phrase in slightly different ways (phones capitalise the first letter, add a space at
// the end, double spaces). So the password is lower-cased and its spaces squashed before it is sent, and
// scripts/add-members.ts stores it the same way. "37 Sneaky penguins  juggle sprouts " works.
// Used by the site (src/views/login.ts) and by the member scripts, so both always agree.

export function normalisePassword(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toLowerCase();
}
