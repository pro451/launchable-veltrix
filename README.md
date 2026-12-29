# Launchable — by Veltrix Solutions

By **Hanshik Raj Nagula**, Founder of **Veltrix Solutions** — https://pro451.github.io/ · GitHub [@pro451](https://github.com/pro451)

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
  instant built-in writing. Provider failure = built-in fallback, labelled on the card.
- Minimal UI: white, black, one blue accent, lots of space. Command palette
  (⌘K / Ctrl K). Flow: 1 Account (Clerk GitHub/Google/email instant buttons)
  → 2 Tell Vex → 3 API key (BYOK) → 4 Launch dashboard.

**Key safety:** the key is stored only in the browser (localStorage
`launchable.byok.v1`), shown masked, sent only as an Authorization header to the
base URL the user chose. There is no Launchable server to receive it. Clear-key
button wipes it. https required except localhost. Browser calls need provider
CORS support (OpenRouter/Ollama usually fine); token billing is the user's.

**Honest limits:** nothing published/posted/sent, no checkout, prices are

hosting, connected accounts, approval on every send, adult account holder for
payments/ad accounts.

## Install

```bash
npx launchable-veltrix          # CLI/server, http://localhost:8787
npm i -g launchable-veltrix     # then: launchable --port 8787
```

Windows: download `launchable.exe` from the GitHub Releases page and run it —
no Node install needed. Data + auth secret persist next to the exe
(`launchable-data.json`, `.launchable-secret`). Set `MONGODB_URI` for Atlas.

Live: https://launchable-veltrix.vercel.app/ · https://pro451.github.io/launchable-veltrix/

## Run
Open `index.html` in a browser, or serve the folder:
`python3 -m http.server 8000 --directory ~/workspace/launchable`

## Test
`node --test 'tests/*.test.js'` — generator + BYOK + backend + platform + Vercel handler tests.

## Backend
`server.js` — Node 18+ stdlib; the only dependency is the `mongodb` driver,
loaded only when `MONGODB_URI` is set (`npm install` before deploy). Serves the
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
- Storage: **MongoDB Atlas when `MONGODB_URI` is set (persistent)**,
  otherwise atomic JSON file DB at `DATA_FILE` (default `data/db.json`).

Frontend: Backend panel takes a backend URL + login. No URL = workspace in this browser,
unchanged. Logged in: launches save projects, finished Vex drafts save as
tasks, model calls use the proxy with direct/built-in fallback.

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
  Set `MONGODB_URI` (Atlas, below) for persistent data. Without it the
  JSON DB writes to `/tmp`, ephemeral and per-instance — accounts/projects
  can vanish on redeploy or scale-out. BYOK proxy works serverless (45s provider timeout,
  under Vercel function limits on free tier for typical calls).
- **Docker** (`Dockerfile`): `docker build -t launchable . && docker run
  -p 8787:8787 -v launchable-data:/data -e AUTH_SECRET=... launchable` —
  volume keeps the JSON DB. Any VPS/own machine works the same way.
- Before real users: email verification/password reset,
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

**Flow v4 (first page):** sign up / log in (Clerk gate, local backend auth
and browser workspace fallbacks) → Tell Vex your business/task → add your
BYOK API key (or continue with built-in writing) → Launch into the dashboard
with the business generated. Stepper: 1 Account · 2 Tell Vex · 3 API key ·
4 Launch (`flow.js`, state in `launchable.flow.v1`, never passwords/keys).
Returning users who finished land on the dashboard; **+ New launch** reopens
the flow.

**New APIs:** `GET /api/config`, `GET /api/features`, CRUD
`/api/businesses|products|orders|integrations|events`, `GET /api/analytics`,
project `PATCH` (versions/publish/customDomain/restore), task
schedule/recurring/pause/retry. All owned per-user.

## Persistent DB — MongoDB Atlas
Set `MONGODB_URI` and all data survives redeploys/restarts/serverless
cold starts. Unset = file DB fallback (local only).

Collections (auto-created with indexes on first connect): `users`,
`projects`, `tasks`, `businesses`, `products`, `orders`, `waitlist`,
`integrations`, `events`. Unique `id` everywhere, unique `email` on
users/waitlist, `userId` index on owned collections. Database name from
`MONGODB_DB` (default `launchable`). If Atlas is empty and a local file
DB has data, it is migrated up once on first connect. `GET /api/health`
and `GET /api/config` report `database: {mode, persistent, ready}`; if
Atlas is unreachable the API returns 503 instead of silently losing data.

Setup (free M0 cluster; GitHub Student Pack includes $50 Atlas credit):
1. Redeem MongoDB Atlas from the Student Pack, create a free **M0** cluster.
2. Database Access → add a DB user with a strong generated password.
3. Network Access → allow your host. Vercel/Render free tiers have no fixed
   egress IP, so `0.0.0.0/0` is the practical option — the DB password is
   then the only gate, keep it long, unique, and only in host env vars.
4. Connect → Drivers → copy the `mongodb+srv://…` string, fill in the DB
   user/password, set it as `MONGODB_URI` in Vercel/Render env (never in
   git, never in frontend code). Redeploy, check `/api/health` shows
   `"database":{"mode":"mongodb","persistent":true,"ready":true}`.

Honest limits: the server caches collections in memory and writes through
on every save (awaited before responding). That is correct for one
instance / pilot scale; many concurrent serverless instances can overwrite
each other's snapshots (last writer wins). Before heavy multi-instance
traffic, move routes to per-document queries. Backups: Atlas M0 has no
continuous backup — export periodically once real users exist.


## Local model — free, no API key (EXE / localhost)

You do **not** need an API key. Run a model on your own computer and Vex uses it:

- **Ollama**: install from ollama.com, `ollama pull llama3.1`, keep Ollama running (`http://localhost:11434/v1`).
- **LM Studio**: load a model, start the local server on port 1234 (`http://localhost:1234/v1`), enable CORS if offered.
- **llama.cpp**: `llama-server --port 8080` (`http://localhost:8080/v1`).
- **Custom local**: any OpenAI-compatible server on `localhost` / `127.0.0.1`.

In Launchable: **Local model · free · no key → Detect local models → pick model → Save → Test**. Prompts stay on your computer; local calls go browser → localhost directly, never through the cloud backend.

Browser security: on the https website, browsers may block `http://localhost` calls (mixed content / private-network access). The Windows EXE and `http://localhost` version are the reliable way to use local models. Only run local servers you trust and never expose them to the internet. Cloud BYOK still works if you prefer it.

## Workspace app (not a chat)

After onboarding you land in a real workspace: **Dashboard** (Vex action buttons + activity), **Projects** (save/open/export businesses), **Website** (preview, edit via versions, publish steps, download HTML), **Products & orders**, **Tasks** (board + scheduled, approve/pause/retry), **Branding** (logo/colors/brand kit), **Marketing** (7-day calendar + campaign/social/email drafts), **Analytics**, **Integrations**, **Settings · Model** (free local model or cloud key).

Vex executes actions — Create website page, Create product, Build 7-day campaign, Create launch tasks, Make brand kit — creating real pages/products/tasks/calendar entries/files, powered by your local model when connected. Chat is only an optional "Ask Vex" drawer in Tasks.
