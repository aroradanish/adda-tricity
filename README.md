# adda. — the Tricity event board

Find and create house parties, long drives, meetups and weekend plans across **Chandigarh, Mohali and
Panchkula**. React + Vite front end, a Cloudflare Worker API, D1 for persistence, R2 for cover
photos, Firebase Auth for Google/email sign-in, Google Maps for the map (OpenStreetMap
tiles when no Google key is set).

Live preview: https://site-5d7fd1cc99f64fe784d4b254c840ebe6.freebuff.page

## What's in the app

| Area | Route | Notes |
| --- | --- | --- |
| Event feed | `/` | Search + city/category/date/price filters, sticky horizontal trending rail, honest DB stats |
| Explore | `/explore` | Card grid of every plan, with search, city, category and free-only filters |
| Event map | `/map` | Organiser-placed pins (not live GPS) |
| Event page | `/events/:id` | Structured info, safety checklist, group chat, host tools |
| Create event | `/create` | Venue pin picker, date validation, cover upload, safety checklist |
| Dashboard | `/dashboard` | Hosted events, attendee lists (owner only), performance reports, notices, verification |
| Promotions | `/promote` | Launch pricing + private per-account dashboard |
| Food spots | `/eat-out` | Featured restaurants across the Tricity |
| Safety & trust | `/safety` | adda SAFE: 112, confidential incident reports, verification, privacy |
| Help centre | `/help` | FAQs, glossary, support contacts |
| Admin console | `/duck` | Dashboard (outreach, top plans, board health) plus reports, verification, feedback, organisers, attendees, banners |
| Feedback | `/feedback` | Public wall, rate limited |

## Backend

`server/worker.ts` is a single Worker entry point: it wraps the request in the Freebuff auth
middleware, verifies Firebase ID tokens (RS256 via Google's JWKS), serves `/uploads/*` from R2 and
`/api/*` from D1, and falls back to the SPA assets.

Schema is created lazily on first API call (`ensureSchema`), with additive `ALTER TABLE` migrations
for columns added later.

### D1 tables

`events`, `joins`, `chat_messages`, `feedback`, `users`,
`organiser_verifications`, `incident_reports`, `event_notifications`, `event_email_sends`,
`audit_logs`, `rate_limits`, `uploads`, `banners`, `event_metrics`.

`event_metrics` holds the real reach numbers for each plan: page views, card clicks,
registration clicks and the Instagram reach the organiser records from their insights.

### Organiser emails

An organiser can email the people who registered for their plan: a new location, a new time, a
venue change or a general update. The dashboard has the form (`/api/events/:id/notify-email`).

- Addresses stay in D1. The organiser gets a count back, never a list, and each email goes out on
  its own, so no attendee sees another address.
- Only a proven address gets mail (`email_ok`), and an attendee can switch plan emails off in their
  dashboard (`email_off`).
- Every email carries a one-click "stop these emails" link (`/api/email/stop?t=<key>`). The key is a
  random 160-bit value in `users.email_token`, so the link needs no sign-in and cannot be guessed.
  The page it opens has a link to turn the emails back on.
- Spam guard: 3 emails an hour and 6 a day for a plan, 15 a day for an organiser, no repeat of the
  same text within 10 minutes, at most 3 links, no shortened links, and a block on phishing words
  (password, OTP, gift card, prize and so on).
- Every send is written to `event_email_sends` (counts only) and `audit_logs`.
- Needs a `RESEND_API_KEY` and, for a real From line, a verified `EMAIL_FROM` domain in Resend.

### Hero banner space

Next to the homepage headline there is one ad slot, published only by moderators (sale, occasion,
festival or announcement). With no live banner the slot shows an empty, labelled "banner space"
card — nothing is faked. A live banner is one large picture card with its details floating on the
bottom edge (kind pill, end date, title, line of copy, and the call to action), and a
`01 / 03` counter, dot pagination and a pause button underneath. Banners crossfade every 8 seconds
unless the visitor pauses them or asks for reduced motion, which keeps the newest banner. Banners
pause/resume/delete from `/duck → hero banners`; expired `ends_at` banners drop out of
`GET /api/banners` automatically.

A banner can also carry a picture: upload one in the console (stored in R2 like event covers) or
paste an `https://` image link. The console takes a custom width/height in pixels (`banners.image_w`,
`banners.image_h`, 0 = fill the slot width, 180 px tall) with strip / wide / square presets, and the
hero slot crops the picture to that size with `object-cover`.

### Roles and verification

- New accounts are **unverified** and their events show "not verified".
- `POST /api/verify/request` puts the account in `pending`; only a moderator can approve or reject
  (`/api/admin/verify`), which flips `users.verified_status` and the badge on all their events.
- A moderator is either `users.role = 'admin'` in D1 **or** an email listed in the `ADMIN_EMAILS`
  secret (comma separated). For the hosted site, add it under **Sites → Secrets** (never in chat or
  the repo). Locally:

  ```sh
  npx wrangler d1 execute adda-tricity --local -c wrangler.jsonc \
    --command "UPDATE users SET role='admin' WHERE email='you@example.com'"
  ```

- Every moderator action is written to `audit_logs`.

### Admin pages

- `/duck` — the moderator console and dashboard in one page: outreach numbers, top plans, board
  health, reports, verification queue, feedback (with delete), organisers, attendees and hero
  banners. It uses `GET /api/admin/overview`, so the server checks the role.
- `/admin` — redirects to `/duck`.
- `/admin/login` — a separate moderator door: email + password only (no sign-up, no Google), and
  the account's admin role is checked against the API before the console opens. A non-moderator
  account is signed straight back out with a clear message, so a normal visitor can't mistake it
  for the regular sign-in.

To create moderator credentials: sign up that email through `/login` once (Firebase owns the
password), then flip the role with the `UPDATE users …` command above. Nothing else is needed —
the role is read from D1 on every admin request, so the next sign-in at `/admin/login` works.

### API surface

Public: `GET /api/bootstrap`, `GET /api/banners`, `GET/POST /api/feedback`,
`POST /api/events/:id/track` (a view, a card click or a registration click).

Signed in: `POST /api/events`, `POST /api/events/:id/{edit,cancel,complete}`,
`POST /api/events/:id/ig-reach` (host records reach from Instagram insights),
`POST /api/events/:id/{join,leave}`, `GET/POST /api/events/:id/messages`,
`POST /api/events/:id/messages/:mid/{report,delete}`, `GET /api/dashboard`,
`POST /api/uploads`, `POST /api/realtime/ticket`, `POST /api/incidents`,
`POST /api/verify/request`.

Moderator: `GET /api/admin/overview`, `POST /api/admin/verify`, `POST /api/admin/incident`,
`POST /api/admin/attendees` (the roster of any plan), `POST /api/admin/banner` (create / toggle / delete),
`POST /api/admin/feedback` (delete a note).

## Local development

```sh
npm install
cp .env.example .env        # add your Google Maps key (optional; falls back to OpenStreetMap tiles)
npm run dev                  # Vite on http://127.0.0.1:5173 (demo mode, no backend)
```

To run the real Worker locally (D1 + R2 + auth + realtime):

```sh
npm run build                                   # client + worker bundles
npx wrangler dev --local -c freebuff-realtime/wrangler.jsonc   # realtime helper :8787
npx wrangler dev --local -c wrangler.jsonc --port 8788 --var APP_ORIGIN:http://127.0.0.1:8788
```

`npm run dev` serves the UI without a backend and switches to a clearly-labelled demo mode.

## Deploy

The site is deployed with the Sites manifest `freebuff.sites.json` (Worker entry
`dist-worker/worker.js`, assets `dist/`, realtime enabled). Firebase web config in `src/firebase.ts`
is public client configuration — restrict the API key to your domains in Google Cloud Console and
keep the authorized-domains list in Firebase Authentication up to date.

### Deploy to your own Cloudflare account

The live deploy of this account is `https://adda-tricity.email14627.workers.dev` (account
`b0848122adfb89bd3fb5aef2ca583473`, D1 `adda-tricity` = `985c95bc-600a-4797-bfa8-fb2ba46ea227`,
realtime helper `freebuff-sites-realtime-local`). Cover uploads work there without R2: the worker
keeps the image bytes in D1 until an R2 bucket is bound. The address must be added to the Firebase
authorized domains before Google sign-in works.

Everything the build needs is in this repo: `src/`, `server/worker.ts`, `freebuff-realtime/`
(the chat needs two of its files), `public/`, the configs and `package-lock.json`.

1. Sign in once: `npx wrangler login`
2. Make the database, then copy its id into `wrangler.jsonc`
   (`d1_databases[0].database_id`, in place of `local-adda-tricity`):

   ```sh
   npx wrangler d1 create adda-tricity
   ```

3. Make the cover bucket: `npx wrangler r2 bucket create adda-covers`
4. Set `APP_ORIGIN` in `wrangler.jsonc` to the real address, for example
   `https://adda.example.com`.
5. Add the server secrets (never in the repo):

   ```sh
   npx wrangler secret put ADMIN_EMAILS   # comma separated moderator emails
   npx wrangler secret put RESEND_API_KEY # only for organiser email
   npx wrangler secret put EMAIL_FROM     # only for organiser email
   ```

6. Put the browser key in `.env` **before** the build, because the build writes it into the
   browser code: `VITE_GOOGLE_MAPS_KEY`. Without it the map uses OpenStreetMap tiles.
   Google gives 10,000 map loads a month free; the key needs a billing account on file and a
   restriction to your own web addresses. If Google refuses the key (bad key, blocked address,
   `Maps JavaScript API` not enabled), the board and the venue picker fall back to the
   OpenStreetMap tiles on their own instead of showing an empty box.
7. `npm ci && npm run build && npx wrangler deploy`

The tables are made on the first API call, so you do not run a migration by hand.

Two things to know before the first deploy:

- **Chat needs a realtime helper.** `wrangler.jsonc` binds `REALTIME` to the worker
  `freebuff-sites-realtime-local`, which exists only on this computer. On your own account,
  deploy `freebuff-realtime/wrangler.jsonc` under your own name first and put that name in
  `script_name`. Without it, the room chat answers "Realtime not available" and the rest of the
  site works.
- **Sign-in.** Keep the new address in the Firebase Authentication authorized-domains list, and
  add it to the key restrictions in Google Cloud Console.

You can also let Cloudflare build from GitHub: **Workers & Pages → Create → Connect to Git**, then
build command `npm run build` and deploy command `npx wrangler deploy`.

### Deploy from GitHub with Actions

`.github/workflows/deploy.yml` builds and deploys on every push to `main`. It runs the same
`npm run build` and `npx wrangler deploy`, so the result matches the Sites preview: same Worker,
same API, same D1 and R2 bindings.

GitHub Pages cannot host this app. It serves files only, so `/api/...`, sign-in, banners, chat and
`/duck` would answer with the page instead of data.

Set these once in **Settings → Secrets and variables → Actions**:

- Secret `CLOUDFLARE_API_TOKEN` (Cloudflare token with the Workers edit template)
- Secret `CLOUDFLARE_ACCOUNT_ID`
- Variable `D1_DATABASE_ID` (from `npx wrangler d1 create adda-tricity`)
- Variable `APP_ORIGIN` (your public address)
- Optional: variable `REALTIME_SCRIPT`, variable `VITE_GOOGLE_MAPS_KEY`

Worker secrets stay in Cloudflare, not in GitHub. Run `npx wrangler secret put ADMIN_EMAILS` and
`npx wrangler secret put MOD_CODE` once after the first deploy. Without the token the workflow
still builds and prints a warning, then stops before the deploy step.

## Security / privacy notes

- Login redirect targets are validated (`safeNext`) — no open redirect via `?next=`.
- Joins are a single atomic conditional `INSERT … SELECT`, then attendee counts are recomputed from
  the `joins` table, so capacity can't be oversold and duplicates can't inflate counts.
- Attendee lists are returned only for events you host; joining someone else's event never exposes
  their guest list.
- State-changing requests require a same-origin request; every query uses bound parameters.
- Feedback, chat, reports and top-ups are rate limited in D1.
- Cover uploads are size/type checked, quota'd per account (20/day) and served with `nosniff`.
- Cover bytes go to R2 when the `FILES` bucket is bound, and to the D1 `files` table when it is not
  (D1 rows hold about 1 MB, so the browser shrinks a cover to fit).

## Known limitations / next steps

- Boosts are not on sale. The Promote page lists the prices, but no payment gateway is connected,
  so there is no checkout and nothing is charged (needed before charging for boosts or ticketing;
  do it server-side with signed webhooks and a ledger).
- Tickets are counted registrations, not QR check-ins; occupancy is not tracked per entry/exit.
- Maps use Google Maps when `VITE_GOOGLE_MAPS_KEY` is set and Google accepts the key, and
  OpenStreetMap tiles otherwise. The venue picker in the plan form uses the same map.
- Instagram reach is self-reported by the organiser; there is no Instagram API connection.
- Roadmap: QR check-in, attendee notifications by email/push, weather alerts, and a human-reviewed
  risk checklist for large events.

## SEO

The app is a single-page React build, so search and social crawlers are handled in
the Worker: every HTML navigation is rewritten with that page's head, and SPA
navigation keeps the same tags up to date in the browser.

### What is generated

| Route | Head |
| --- | --- |
| `/` | site title, description, `WebSite` + `Organization` + breadcrumb JSON-LD |
| `/explore` | explore page title and description |
| `/map` | map page title and description |
| `/events/:id` | unique title and description, canonical, `Event` + `BreadcrumbList` JSON-LD (name, date, status, area-level `Place`, `Offer`, capacity), `og:type=article` |
| `/events-in/:city` | city landing page, `CollectionPage` JSON-LD |
| `/events-in/:city/:category` | city × category landing page, `CollectionPage` JSON-LD |
| `/eat-out`, `/safety`, `/help`, `/feedback`, `/create`, `/promote` | unique title and description |
| `/login`, `/dashboard`, `/admin`, `/admin/login`, `/duck` | `noindex, nofollow` |
| anything else | `noindex, nofollow`, no canonical (soft 404) |

- **Privacy:** event metadata and JSON-LD use the area and city only. The street
  address, `venueNote` and exact pin never reach a meta tag or structured data.
- **Social images:** an event's uploaded cover is used when present, otherwise
  `/og-default.jpg` (1200×630-ish brand poster in `public/`). `og:image`,
  `og:image:alt`, `twitter:card` and `twitter:image` are all emitted.
- **`/robots.txt`** allows the board, blocks `/api/`, `/admin`, `/duck`, `/dashboard`,
  `/login`, `/create`, and points at the sitemap.
- **`/sitemap.xml`** is generated per request from D1: static pages, every city
  and city × category landing page, and every active event. It refreshes hourly.
- **Landing pages** exist so "house party in Chandigarh" style searches land on a
  real page: headings, live listings, city and category cross-links, and a
  breadcrumb back into the event pages.

### Search Console and analytics

Both are optional and off while empty. Set them in Sites → Secrets, or locally in
`wrangler.jsonc` under `vars`:

- `GOOGLE_SITE_VERIFICATION` — the `content` value from Search Console's
  **HTML tag** verification method (not the whole tag). Injected as
  `<meta name="google-site-verification">` on every page.
- `GA_MEASUREMENT_ID` — a GA4 id (`G-XXXXXXX`). When set, the Worker injects the
  gtag snippet and the SPA sends a `page_view` on every client-side route change.

After deploying, submit `https://<origin>/sitemap.xml` in Search Console and check
a live event URL with a social preview debugger — the HTML you see there is the
Worker's rewritten head, not the empty SPA shell.
