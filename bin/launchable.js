#!/usr/bin/env node
/* Launchable CLI — start the Launchable server locally.
   Usage: npx launchable-veltrix [--port 8787] [--help]
   Env: PORT, AUTH_SECRET, MONGODB_URI, CLERK_PUBLISHABLE_KEY */
'use strict';
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Launchable by Veltrix Solutions\n\nUsage: launchable [--port <port>]\n\nStarts the Launchable web app + API locally.\nEnv: PORT (default 8787), AUTH_SECRET, MONGODB_URI (optional persistent DB),\n     CLERK_PUBLISHABLE_KEY (optional override)');
  process.exit(0);
}
const pi = args.indexOf('--port');
if (pi >= 0 && args[pi + 1]) process.env.PORT = args[pi + 1];
const { server, store } = require('../server.js');
const port = Number(process.env.PORT || 8787);
server.listen(port, () => {
  console.log('Launchable running: http://localhost:' + port + '  (db: ' + store.mode + ')');
  console.log('Press Ctrl+C to stop.');
});
