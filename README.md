# Not So Secret Santa 🎅

An invite-only Christmas wishlist for the family. Everyone adds gift ideas to their own list, browses everyone else's, and marks things as "I'm getting this". Everyone can see what's been claimed, except the person it's for: **the owner of a list never sees which of their items have been claimed.** That rule is enforced in the database with row-level security, not just hidden in the UI.

- **Frontend:** Vite + vanilla TypeScript, supabase-js v2, three.js (falling snow plus a papercraft sleigh banner)
- **Backend:** Supabase (Postgres, Auth, row-level security). There's no custom server.
- **Hosting:** GitHub Pages, deployed by GitHub Actions
- **Login:** "Sign in with Google" only. There are no passwords and no emails. Public sign-ups are disabled, so only people added with `npm run members:add` can get in: Supabase links their Google sign-in to the account that has the same email address, and refuses any other Google account.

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

Supabase Studio, the local database UI, is at <http://127.0.0.1:54323>. If `npm run db:start` fails to download an image after `npm run go-live`, that's because linking the hosted project pinned its service versions locally: delete `supabase/.temp/*-version` and start again. The local seed only contains synthetic people (`alice@example.com`, `bob@example.com`, `carol@example.com`; Carol is an admin).

**Signing in locally.** Google sign-in is off in the local stack, because it needs a Google client. To use it locally, add `http://127.0.0.1:54321/auth/v1/callback` as an extra authorized redirect URI on a Google web client, put `"enabled": true` and the client's ID and secret (via `env(...)` and `supabase/.env`) in `auth.external.google` in `supabase/config.jsonc`, and restart with `npm run db:stop && npm run db:start`. Then add your own Google address with `npm run members:add`.

## How the frontend is put together

- `src/main.ts`: the session gate and the `#/mine` / `#/family` routes. A logged-in user without a profile sees "You're not on the family list".
- `src/views/login.ts`: "Continue with Google" (`signInWithOAuth`, PKCE flow, Google's account chooser every time). A Google account that isn't on the list comes back with `error_code=signup_disabled` and sees "That Google account isn't on the list". Error text from the URL is never shown, only our own wording for known codes.
- `src/views/my-list.ts`: add, edit and delete your own ideas and change your display name. It never requests claims.
- `src/views/family.ts`: everyone else's lists, with Claim / Un-claim, a "You're getting" summary, and admin delete.
- `src/dom.ts`: the only way the app builds HTML. User text always goes in as text nodes, never as markup. External links must pass `safeHttpUrl` (http/https only) and open with `rel="noopener noreferrer"`.
- `src/database.types.ts` is generated: after changing a migration, run `npm run db:reset && npm run db:types`.
- The production build adds a Content-Security-Policy meta tag (`vite.config.ts`). Scripts and styles may only come from the site itself, and network calls may only go to `VITE_SUPABASE_URL`.
- `src/background/snow.ts`: the falling snow and a few twinkling lights, on one fixed canvas behind the page. All the motion is in the shader.
- `src/banner/sleigh.ts`: the papercraft banner. Santa's sleigh and four reindeer cross a paper night sky every 20 seconds or so, built from cut cards with real thickness, printed cut edges and soft shadows. It uses the [papercraft](https://github.com/xikhar/papercraft) kit, vendored in `src/vendor/papercraft/` (see `SOURCE.md` there).
- Both are lazy chunks, loaded once the page is idle, so three.js never delays the login form. They pause when the tab is hidden; the banner also pauses when it's scrolled out of view, and renders nothing between passes. With *reduce motion* switched on, both show a still frame. If WebGL isn't available, the plain CSS night sky stays. Data Saver mode skips them.

## Scripts

| Command                          | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                    | Vite dev server                                                      |
| `npm run build`                  | Type-check and build to `dist/`                                      |
| `npm run check:secrets`          | Fails if `dist/` contains anything that bypasses row-level security |
| `npm run db:start` / `db:stop`   | Start or stop the local Supabase stack                               |
| `npm run db:reset`               | Re-create the local DB from migrations + `supabase/seed.sql`         |
| `npm run db:test`                | Run the pgTAP access-rule tests                                      |
| `npm run db:types`               | Regenerate `src/database.types.ts` from the local schema            |
| `npm run members:add`            | Add everyone in `family.json` (silently, no invite email)            |
| `npm run members:remove -- <email>` | Delete a member and everything they own (asks first; `--yes` skips) |
| `npm run members:admin -- <email>`  | Make someone an admin (`--revoke` to undo)                        |
| `npm run members:*:hosted`       | The same three, against the hosted project (reads `.env.hosted`)    |
| `npm run go-live`                | One-time setup of the hosted project and GitHub Pages (see below)   |

## Secrets

- `.env` and `family.json` are gitignored. `.env.example` contains placeholders only.
- Only `VITE_*` variables are bundled into the site. The anon/publishable key is public by design, because access is enforced by row-level security.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses row-level security. Only the local `scripts/` use it, and it must never get a `VITE_` prefix. `npm run check:secrets` runs after every CI build as a backstop.

## Who can find out who's a member

Nobody can type in someone else's email address to check whether they're on the list: the site never asks for an email. Signing in with Google only ever tells you whether *your own* Google account is on the list. Google learns that you signed in to this site, as with any "Sign in with Google"; it never sees the lists.

## Family members

Members are added from a JSON file, never through the site:

```bash
cp family.example.json family.json      # gitignored; put the real emails and names in it
npm run members:add                     # local
npm run members:add:hosted              # the real site
```

- Nobody gets an email when they're added. Send them the link; they tap "Continue with Google".
- Use the **exact address of each person's Google account** (the one shown at the top of their Gmail or in their Google account settings). Supabase matches it letter for letter, so `firstlast@gmail.com` won't match a Google account registered as `first.last@gmail.com`. Someone without Gmail can still have a Google account on their own email address.
- Running it again is safe: people already on the list are skipped.
- `name` is what the rest of the family sees. Everyone can change their own name later on the "My list" page.
- To remove someone: `npm run members:remove:hosted -- their@email`. Their list, their claims, and other people's claims on their ideas are deleted with them.
- Admins can delete any idea, for tidying up. Grant it with `npm run members:admin:hosted -- their@email` (`--revoke` to take it away). It can't be changed from the browser.

## Going live

The hosted Supabase project should be in an **EU region** (the family's data stays under GDPR), and **empty**. `npm run go-live` stops if either isn't true.

1. **A Google sign-in client.** In the [Google Cloud console](https://console.cloud.google.com/), create a project (e.g. "Not So Secret Santa"), then open **Google Auth Platform**:
   - **Branding:** app name "Not So Secret Santa", your email as the support and developer contact.
   - **Audience:** "External", then **Publish app**. It only asks for name and email address, which needs no Google review. (Left in "Testing", only test users you list there could sign in.)
   - **Clients → Create client:** type "Web application". Under **Authorized redirect URIs** add `https://<project-ref>.supabase.co/auth/v1/callback`. Copy the client ID and the client secret (the secret is only shown once).
2. **`.env.hosted`.** `cp .env.hosted.example .env.hosted` and fill in every value. The project ref, URL and both keys are in the Supabase dashboard under Project Settings; the database password under Project Settings → Database (reset it there if you don't know it); the Google client ID and secret from step 1.
3. **Log in to the CLIs.** `npx supabase login` (opens the browser), and `gh auth status` should show DoDemDishes.
4. **Run `npm run go-live`.** It checks the region and that the database is empty, writes the project ref into `supabase/config.jsonc`, links the project, then runs `supabase db push` (the schema and access rules) and `supabase config push` (Google sign-in on, email sign-in and public sign-ups off, `site_url` and the allowed redirect URL). Both show what they'll change and ask before doing it. It then reads the live auth settings back to make sure. Finally it sets the two GitHub secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), switches Pages to "GitHub Actions" and starts the deploy. The seed data is never pushed.
5. **Commit** the project ref `go-live` wrote into `supabase/config.jsonc` (the ref isn't secret: it's in the site's address for the API).
6. **Add the family:** `cp family.example.json family.json`, fill it in with each person's Google address, then `npm run members:add:hosted`. Then `npm run members:admin:hosted -- <your email>`.
7. **Smoke test on a phone** at <https://dodemdishes.github.io/xmas-list-2026/>: sign in with Google, add an idea, have someone else claim it, and check you can't see the claim.

After that, every push to `main` rebuilds and redeploys the site (`.github/workflows/deploy.yml`) and reruns the database tests (`.github/workflows/db-tests.yml`). Schema changes go out with `npx supabase db push`.

## Credits

The papercraft look comes from [papercraft](https://github.com/xikhar/papercraft) by Shikhar (MIT), vendored unmodified in `src/vendor/papercraft/`.
