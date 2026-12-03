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

The local seed only contains synthetic people (`alice@example.com`, `bob@example.com`, `carol@example.com`; Carol is an admin). To log in as one of them, type their email, then copy the code from the newest email in Mailpit. A new code can be requested once a minute per person.

## How the frontend is put together

- `src/main.ts`: the session gate and the `#/mine` / `#/family` routes. A logged-in user without a profile sees "You're not on the family list".
- `src/views/login.ts`: email → 6-digit code (`signInWithOtp` with `shouldCreateUser: false`, then `verifyOtp`). The code step survives a page reload in the same tab, so switching to the mail app on a phone doesn't lose it.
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

## Known limitation: membership can be detected

For any email that isn't on the list, the login screen shows the same "If you're on the family list, a code is on its way" message as for members. Supabase's auth API, however, answers unknown emails with a different error code. Someone who opens the browser's developer tools can therefore tell whether an email belongs to a member. Closing that gap would need a server-side proxy, and this project deliberately has no custom server. For a family site that trade-off is acceptable.

## Family members

Members are added from a JSON file, never through the site:

```bash
cp family.example.json family.json      # gitignored; put the real emails and names in it
npm run members:add                     # local
npm run members:add:hosted              # the real site
```

- Nobody gets an email when they're added. They open the site, type their email, and get a 6-digit code.
- Running it again is safe: people already on the list are skipped.
- `name` is what the rest of the family sees. Everyone can change their own name later on the "My list" page.
- To remove someone: `npm run members:remove:hosted -- their@email`. Their list, their claims, and other people's claims on their ideas are deleted with them.
- Admins can delete any idea, for tidying up. Grant it with `npm run members:admin:hosted -- their@email` (`--revoke` to take it away). It can't be changed from the browser.

## Going live

The hosted Supabase project should be in an **EU region** (the family's data stays under GDPR), and **empty**. `npm run go-live` stops if either isn't true.

1. **Gmail app password.** On the Google account that will send the codes: Security → 2-Step Verification (must be on) → App passwords → create one called "Family Wishlist".
2. **`.env.hosted`.** `cp .env.hosted.example .env.hosted` and fill in every value. The project ref, URL and both keys are in the Supabase dashboard under Project Settings; the database password under Project Settings → Database (reset it there if you don't know it).
3. **Log in to the CLIs.** `npx supabase login` (opens the browser), and `gh auth status` should show DoDemDishes.
4. **Run `npm run go-live`.** It checks the region and that the database is empty, writes the project ref into `supabase/config.jsonc`, links the project, then runs `supabase db push` (the schema and access rules) and `supabase config push` (no public sign-ups, 6-digit codes valid for 1 hour, the code email template, Gmail SMTP, `site_url`). Both show what they'll change and ask before doing it. Finally it sets the two GitHub secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), switches Pages to "GitHub Actions" and starts the deploy. The seed data is never pushed.
5. **Check the email template.** Supabase dashboard → Authentication → Emails → "Magic link". It should say "Your Family Wishlist code" and show `{{ .Token }}`, with no link. If it still shows the default magic-link email, paste in `supabase/templates/magic_link.html` and the subject `Your Family Wishlist code: {{ .Token }}` by hand.
6. **Check auth settings** in the same area: "Allow new users to sign up" is off, the SMTP sender is your Gmail address, and the site URL is `https://dodemdishes.github.io/xmas-list-2026/`.
7. **Commit** the project ref `go-live` wrote into `supabase/config.jsonc` (the ref isn't secret: it's in the site's address for the API).
8. **Add the family:** `cp family.example.json family.json`, fill it in, then `npm run members:add:hosted`. Then `npm run members:admin:hosted -- <your email>`.
9. **Smoke test on a phone** at <https://dodemdishes.github.io/xmas-list-2026/>: log in with the code, add an idea, have someone else claim it, and check you can't see the claim.

After that, every push to `main` rebuilds and redeploys the site (`.github/workflows/deploy.yml`) and reruns the database tests (`.github/workflows/db-tests.yml`). Schema changes go out with `npx supabase db push`.

## Credits

The papercraft look comes from [papercraft](https://github.com/xikhar/papercraft) by Shikhar (MIT), vendored unmodified in `src/vendor/papercraft/`.
