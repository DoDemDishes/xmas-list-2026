# Not So Secret Santa 🎅

An invite-only Christmas wishlist for the family. Everyone adds gift ideas to their own list, browses everyone else's, and marks things as "I'm getting this". Everyone can see what's been claimed, except the person it's for: **the owner of a list never sees which of their items have been claimed.** That rule is enforced in the database with row-level security, not just hidden in the UI.

- **Frontend:** Vite + vanilla TypeScript, supabase-js v2, three.js (falling snow plus a papercraft sleigh banner)
- **Backend:** Supabase (Postgres, Auth, row-level security). There's no custom server.
- **Hosting:** GitHub Pages, deployed by GitHub Actions
- **Languages:** English and Polish, switched with the flags in the top corner. A phone set to Polish starts in Polish; the choice is remembered on each device.
- **Login:** your own email address plus one shared **family password**, a memorable silly sentence like "37 sneaky penguins juggle sprouts". Only the email addresses in `family.json` (added with `npm run members:add`) have accounts. Public sign-ups are off and the site never sends an email.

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

**Logging in locally.** The seed people all have the local family password `local test password` (also `FAMILY_PASSWORD` in `.env.example`, so `npm run members:add` gives it to anyone you add locally). It's a test value for the local stack only.

## How the frontend is put together

- `src/main.ts`: the session gate and the `#/mine` / `#/family` routes. A logged-in user without a profile sees "You're not on the family list".
- `src/views/login.ts`: email + family password (`signInWithPassword`). A wrong password and an email that isn't on the list get the same message. `src/password.ts` lower-cases the password and squashes spaces first, so phones' auto-capitals don't matter; the member scripts store it the same way. The client ignores tokens in the URL (`detectSessionInUrl: false`), so no link can log anyone in.
- `src/views/my-list.ts`: add, edit and delete your own ideas and change your display name. It never requests claims.
- `src/views/family.ts`: everyone else's lists, with Claim / Un-claim, a "You're getting" summary, and admin delete.
- `src/i18n.ts`: every piece of on-screen text, in English and Polish (TypeScript makes sure both have the same keys). Views read `t.someKey` when they draw; switching language redraws the current screen. The Polish text never declines family members' names or needs to know their gender: "Zarezerwowane: Anna", not "Zarezerwowała Anna".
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
| `npm run password`               | Show the family password (`-- --new` makes a new one in `.env.hosted`) |
| `npm run go-live`                | One-time setup of the hosted project and GitHub Pages (see below)   |

## Secrets

- `.env`, `.env.hosted` and `family.json` are gitignored. The example files contain placeholders and local test values only. The real family password lives only in `.env.hosted`.
- Only `VITE_*` variables are bundled into the site. The anon/publishable key is public by design, because access is enforced by row-level security.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses row-level security. Only the local `scripts/` use it, and it must never get a `VITE_` prefix. `npm run check:secrets` runs after every CI build as a backstop.

## What the shared password does and doesn't protect

- **Strangers can't get in.** They'd need the family password *and* the email address of someone on the list. Supabase allows 30 login attempts per 5 minutes per IP address, and the password is one of about 1.6 billion (a number from 2 to 99 and four words picked from 64 each).
- **Nobody can find out who's on the list.** A wrong password and an email address that isn't on the list get exactly the same answer.
- **It's the honour system inside the family.** Anyone with the password can log in as any other member whose email address they know, and from there see the claims on their own list. The database still never shows you your own claims while you're logged in as yourself. If that ever matters, change the password (below) or give people their own passwords.
- To change the password: `npm run password -- --new`, then `npm run members:add:hosted` (everyone in `family.json` gets the new one; anyone logged in stays logged in).

## Family members

Members are added from a JSON file, never through the site:

```bash
cp family.example.json family.json      # gitignored; put the real emails and names in it
npm run members:add                     # local
npm run members:add:hosted              # the real site
```

- Nobody gets an email when they're added. Send them the link, the family password (`npm run password`) and the email address you put in for them.
- Any email address works, Gmail or not. Capitals don't matter.
- Running it again is safe: nobody is added twice, and everyone in the file gets the current family password (handy if someone changed theirs).
- Taking someone out of `family.json` doesn't remove them; use `members:remove` for that.
- `name` is what the rest of the family sees. Everyone can change their own name later on the "My list" page.
- To remove someone: `npm run members:remove:hosted -- their@email`. Their list, their claims, and other people's claims on their ideas are deleted with them.
- Admins can delete any idea, for tidying up. Grant it with `npm run members:admin:hosted -- their@email` (`--revoke` to take it away). It can't be changed from the browser.

## Going live

The hosted Supabase project should be in an **EU region** (the family's data stays under GDPR), and **empty**. `npm run go-live` stops if either isn't true.

1. **`.env.hosted`.** `cp .env.hosted.example .env.hosted` and fill in the Supabase values: the project ref, URL and both keys are in the dashboard under Project Settings, the database password under Project Settings → Database (reset it there if you don't know it). Then `npm run password -- --new` to make the family password.
2. **Log in to the CLIs.** `npx supabase login` (opens the browser), and `gh auth status` should list DoDemDishes (it doesn't have to be the active account).
3. **Run `npm run go-live`** in the Terminal app. It checks the region and that the database is empty, writes the project ref into `supabase/config.jsonc`, links the project, then runs `supabase db push` (the schema and access rules) and `supabase config push` (email + password login on, public sign-ups off, minimum password length, `site_url`). Both show what they'll change and ask first; the default answer is no, so type `y`. It then reads the live auth settings back to make sure, sets the two GitHub secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), switches Pages to "GitHub Actions" and starts the deploy. The seed data is never pushed.
4. **Commit** the project ref `go-live` wrote into `supabase/config.jsonc` (the ref isn't secret: it's in the site's address for the API).
5. **Add the family:** `cp family.example.json family.json`, fill in everyone's email address and name, then `npm run members:add:hosted`, and `npm run members:admin:hosted -- <your email>`.
6. **Send everyone** the link, the family password (`npm run password`) and the email address you used for them.
7. **Smoke test on a phone** at <https://dodemdishes.github.io/xmas-list-2026/>: log in, add an idea, have someone else claim it, and check you can't see the claim.

After that, every push to `main` rebuilds and redeploys the site (`.github/workflows/deploy.yml`) and reruns the database tests (`.github/workflows/db-tests.yml`). Schema changes go out with `npx supabase db push`.

## Credits

The papercraft look comes from [papercraft](https://github.com/xikhar/papercraft) by Shikhar (MIT), vendored unmodified in `src/vendor/papercraft/`.
