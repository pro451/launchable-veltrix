# Launchable — by Veltrix Solutions

Original product inspired by the "idea in, business out" pitch format. No copied
code, branding, footage or script from any other platform.

**What it does:**
- Type one idea → generated business website preview (5 templates: shop, food,
  service, creator, software + general), phone/desktop toggle, download as HTML.
- 45-second pitch timer with animated step checklist (idea → site → ad → post → open).
- **Vex**, AI employee: task board (Queued → Working → Done) drafting ads, social
  posts, email and support replies; chat routes commands to tasks.
- **BYOK — bring your own API key, any provider:** OpenAI, OpenRouter, Groq,
  Together, Mistral, local Ollama, or any OpenAI-compatible endpoint. Pick a
  provider, paste key, test connection, Vex writes with your model. No key =
  free deterministic demo mode. Provider failure = honest demo fallback.
- Command palette (⌘K / Ctrl K), magnetic tactile "smash" buttons, marquee,
  sticker tags — electric brutalist-editorial UI, distinct from Aegis.

**Key safety:** the key is stored only in the browser (localStorage
`launchable.byok.v1`), shown masked, sent only as an Authorization header to the
base URL the user chose. There is no Launchable server to receive it. Clear-key
button wipes it. https required except localhost. Browser calls need provider
CORS support (OpenRouter/Ollama usually fine); token billing is the user's.

**Honest limits:** nothing published/posted/sent, no checkout, prices are
placeholders, website preview is template-generated. Real launch needs domain,
hosting, connected accounts, approval on every send, adult account holder for
payments/ad accounts.

## Run
Open `index.html` in a browser, or serve the folder:
`python3 -m http.server 8000 --directory ~/workspace/launchable`

## Test
`node --test 'tests/*.test.js'` — generator + BYOK + backend + platform + Vercel handler tests.

## Backend (optional, zero dependencies)
`server.js` — Node 18+ stdlib only, no npm install needed. Serves the
frontend plus REST API:

- `GET /api/health`
- `POST /api/auth/signup` / `POST /api/auth/login` — scrypt-hashed passwords,
  HMAC session tokens (7 days). `GET /api/me`
- `POST/GET /api/projects`, `GET/DELETE /api/projects/:id` — saved generated sites
- `POST/GET /api/tasks`, `PATCH /api/tasks/:id` — Vex drafts (approve status)
- `POST /api/waitlist` — deduped spot; `GET /api/waitlist` public count only,
  full list needs `X-Admin-Token` matching `ADMIN_TOKEN`
- `POST /api/byok/chat` — login required, provider key in `X-Provider-Key`
  header per request, forwarded once, **never stored or logged**. Solves
  provider CORS. SSRF guards: https only, private/metadata hosts blocked,
  local Ollama only with `ALLOW_LOCAL_PROVIDER=1` (self-hosting).
- CORS (`CORS_ORIGIN`), in-memory rate limits, 256KB body cap, security headers.
- Storage: atomic JSON file DB at `DATA_FILE` (default `data/db.json`).

Frontend: Backend panel takes a backend URL + login. No URL = local demo,
unchanged. Logged in: launches save projects, finished Vex drafts save as
tasks, model calls use the proxy with direct/demo fallback.

Run: `AUTH_SECRET=<long-random> npm start` → http://localhost:8787
Env: see `.env.example`. Tests: `npm test` incl. proof the
provider key and plaintext password never reach the DB file.

## Deploy (honest limits)
- **Render** (`render.yaml` included): free web service, no card for free
  tier at time of writing, but free instances sleep when idle and the disk
  is ephemeral — `DATA_FILE=/tmp/...` data is lost on redeploy/restart.
  Real persistence needs a paid disk or external DB.
- **Heroku** (`Procfile` included): student credit ($13/mo x24 via GitHub
  Student Pack) can cover a dyno, but Heroku generally requires a card on
  the account and dyno filesystems are ephemeral — JSON DB will not survive
  restarts. Use Heroku Postgres / external DB before real users.
- **Appwrite**: good for auth/database/storage (Education plan free 6
  months via Student Pack), but it does not run this Node server as-is;
  using it means rewriting data layer to Appwrite SDK + a separate host
  for the BYOK proxy. Not wired up here.
- **Vercel** (`vercel.json` + `api/index.js` included): free serverless
  deploy — import the GitHub repo in Vercel, framework preset "Other", no
  build command. Static frontend is served from root; `/api/*` rewrites to
  the Node function exporting `server.js`'s handler. Set `AUTH_SECRET`
  (long random) in Vercel env or login tokens break across cold starts.
  Honest limit: the JSON DB writes to `/tmp`, which is ephemeral and
  per-instance on Vercel — accounts/projects can vanish on redeploy or
  scale-out. Fine for demo/pilot; move to a real DB (Neon/Supabase/Appwrite)
  before real users. BYOK proxy works serverless (45s provider timeout,
  under Vercel function limits on free tier for typical calls).
- **Docker** (`Dockerfile`): `docker build -t launchable . && docker run
  -p 8787:8787 -v launchable-data:/data -e AUTH_SECRET=... launchable` —
  volume keeps the JSON DB. Any VPS/own machine works the same way.
- Before real users: persistent DB, email verification/password reset,
  HTTPS domain, backups, and an adult account holder for paid hosting.


## Platform v2 — 13 categories, free/BYOK
Feature matrix in the app (`#platform`): Vex tasks (schedule/recurring/approval/
pause/retry), website versions/restore/publish-preview/domain steps, branding
(SVG logo/colors/fonts/kit), commerce (products/discounts/orders + your
Stripe/Whop https checkout link), marketing/social/email/research/SEO drafts,
integrations config, analytics from real local/backend counts, security
permissions + AES-GCM encrypted local vault note, free pricing.

**Connect-required, never faked:** real payments (Stripe/Whop adult account),
social posting, email sending/inbox, AI phone number, domain purchase/DNS,
Gmail/Calendar/Sheets/Slack/Notion/HubSpot OAuth. Drafts and records work now;
connecting those accounts is the unlock.

**Clerk auth (on by default):** the Launchable Clerk app (Development
instance, Email/Google/GitHub, created on the GitHub Student Pack account)
is wired in — publishable key `pk_test_cXVhbGl0eS1qYWNrYWwtMzc2OS5jbGVyay5hY2NvdW50cy5kZXYk` is the frontend default
(`clerk.js` `DEFAULT_PUBLISHABLE_KEY`) and backend default
(`GET /api/config` serves it). Override per-browser in the Platform panel or
per-deploy with `CLERK_PUBLISHABLE_KEY` (use a `pk_live_…` key + custom SSO
credentials for production). Secret keys (`sk_…`) are rejected in the
browser. Local scrypt/HMAC auth remains as fallback.

**New APIs:** `GET /api/config`, `GET /api/features`, CRUD
`/api/businesses|products|orders|integrations|events`, `GET /api/analytics`,
project `PATCH` (versions/publish/customDomain/restore), task
schedule/recurring/pause/retry. All owned per-user.
