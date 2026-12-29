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
`node --test 'tests/*.test.js'` — 15 tests (generator + BYOK).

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
Env: see `.env.example`. Tests: `npm test` — 21 tests incl. proof the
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
- **Docker** (`Dockerfile`): `docker build -t launchable . && docker run
  -p 8787:8787 -v launchable-data:/data -e AUTH_SECRET=... launchable` —
  volume keeps the JSON DB. Any VPS/own machine works the same way.
- Before real users: persistent DB, email verification/password reset,
  HTTPS domain, backups, and an adult account holder for paid hosting.
