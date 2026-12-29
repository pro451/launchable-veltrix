# Launchable — by Veltrix Solutions

Original demo inspired by the "idea in, business out" pitch format. No copied code,
branding, footage or script from any other platform.

**What it does (all local, deterministic, offline):**
- Type one idea → generated business website preview (5 templates: shop, food,
  service, creator, software + general), phone/desktop toggle, download as HTML.
- 45-second pitch timer with step checklist (idea → site → ad → post → open).
- **Vex**, demo AI employee: task board (Queued → Working → Done) drafting ads,
  social posts, email and support replies; chat mock routes commands to tasks.

**Honest limits:** no real AI model, nothing published/posted/sent, no checkout,
prices are placeholders. Real version needs domain, hosting, connected accounts,
approval on every send, adult account holder for payments/ad accounts.

## Run
Open `index.html` in a browser, or serve the folder:
`python3 -m http.server 8000 --directory ~/workspace/launchable`

## Test
`node --test 'tests/*.test.js'`
