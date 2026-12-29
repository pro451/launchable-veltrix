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
