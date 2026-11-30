# Family Wishlist 🎄

An invite-only Christmas wishlist for the family. Everyone adds gift ideas to their own list, browses everyone else's, and marks things as "I'm getting this". **The owner of a list never sees which of their items have been claimed.** That rule is enforced in the database with row-level security, not just hidden in the UI.

- **Frontend:** Vite + vanilla TypeScript, supabase-js v2, three.js (falling snow plus a papercraft sleigh banner)
- **Backend:** Supabase (Postgres, Auth, row-level security). There's no custom server.
- **Hosting:** GitHub Pages, deployed by GitHub Actions
- **Login:** a 6-digit code sent by email. There are no passwords and no magic links. Public sign-ups are disabled, so only people added with `npm run members:add` can log in.

## Prerequisites

- Node.js 22.18 or newer. The member scripts use Node's built-in TypeScript support.
- Docker Desktop, running. The local Supabase stack runs in containers.
- The Supabase CLI is a dev dependency, so `npx supabase …` uses the pinned version and you don't need a global install.

## Local setup

```bash
npm ci
npm run db:start          # starts local Supabase; prints the API URL and keys
cp .env.example .env      # then paste the local values printed above
npm run db:reset          # applies migrations + synthetic seed data
npm run dev               # http://localhost:5173/xmas-list-2026/
```

Fill in `.env` with the output of `npm run db:start` (or `npx supabase status`):

| `.env` variable             | from `supabase status`              |
| --------------------------- | ----------------------------------- |
| `VITE_SUPABASE_URL`         | API URL (`http://127.0.0.1:54321`)  |
| `VITE_SUPABASE_ANON_KEY`    | anon / publishable key              |
| `SUPABASE_URL`              | API URL                             |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key           |

Login codes don't leave your machine in local dev. Supabase captures every email in **Mailpit** at <http://127.0.0.1:54324>. Supabase Studio, the local database UI, is at <http://127.0.0.1:54323>.

The local seed only contains synthetic people (`alice@example.com`, `bob@example.com`, `carol@example.com`).

## Scripts

| Command                          | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                    | Vite dev server                                                      |
| `npm run build`                  | Type-check and build to `dist/`                                      |
| `npm run check:secrets`          | Fails if `dist/` contains anything that bypasses row-level security |
| `npm run db:start` / `db:stop`   | Start or stop the local Supabase stack                               |
| `npm run db:reset`               | Re-create the local DB from migrations + `supabase/seed.sql`         |
| `npm run db:test`                | Run the pgTAP access-rule tests                                      |
| `npm run members:add`            | Add everyone in `family.json` (silently, no invite email)            |
| `npm run members:remove -- <email>` | Delete a member and everything they own                           |
| `npm run members:admin -- <email>`  | Make someone an admin (`--revoke` to undo)                        |

## Secrets

- `.env` and `family.json` are gitignored. `.env.example` contains placeholders only.
- Only `VITE_*` variables are bundled into the site. The anon/publishable key is public by design, because access is enforced by row-level security.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses row-level security. Only the local `scripts/` use it, and it must never get a `VITE_` prefix. `npm run check:secrets` runs after every CI build as a backstop.

## Known limitation: membership can be detected

For any email that isn't on the list, the login screen shows the same "If you're on the family list, a code is on its way" message as for members. Supabase's auth API, however, answers unknown emails with a different error code. Someone who opens the browser's developer tools can therefore tell whether an email belongs to a member. Closing that gap would need a server-side proxy, and this project deliberately has no custom server. For a family site that trade-off is acceptable.

## Going live

The checklist arrives in step 6.
