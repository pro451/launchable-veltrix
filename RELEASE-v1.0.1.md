# Launchable v1.0.1 — Local model, free, no API key

Real product update: EXE/npm users no longer need an API key.

## What's new
- **Local model mode (free, no key)**: Ollama `localhost:11434`, LM Studio `localhost:1234`, llama.cpp `localhost:8080`, custom local OpenAI-compatible.
- **Detect local models**: probes all three, lists installed/loaded models, one-tap pick. Clear error states: no server, server-but-no-model, https-site localhost blocking.
- **Onboarding guide in-app**: install links, model download commands with copy buttons (`ollama pull llama3.2:3b` / `qwen2.5:7b`), RAM guidance, troubleshooting.
- **Real Vex generation** on your local model; prompts stay on your computer; local calls go browser → localhost direct, never via cloud backend. Projects/tasks save as before.
- Cloud BYOK unchanged for people who prefer it.

## Use it
- Windows: download `launchable.exe` below, run it (unsigned — SmartScreen: More info → Run anyway), open the local address it prints.
- npm: `npx launchable-veltrix`
- Then: Local model → Detect → pick model → Save → Test → Launch.

## Browser security note
On the https website, browsers may block `http://localhost` (mixed content / private-network access). The EXE / localhost app is the reliable local-model path. Only run local servers you trust; never expose them to the internet.

— Veltrix Solutions

## Also in v1.0.1: workspace app, not a chat
Dashboard/Projects/Website/Products/Tasks/Branding/Marketing calendar/Analytics/Integrations/Settings views. Vex action buttons create real pages, products, tasks, campaigns and files (local model powered). Chat demoted to optional drawer.
