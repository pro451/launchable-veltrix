/* Vercel serverless entry: all /api/* traffic rewrites here (vercel.json).
   Reuses the exact handler from server.js — auth, projects, tasks,
   waitlist, BYOK proxy. Set MONGODB_URI (Atlas) + AUTH_SECRET in Vercel env for
   persistent data; without MONGODB_URI the DB is /tmp JSON (ephemeral). Static frontend is served from repo root. */
'use strict';
const { handler } = require('../server.js');
module.exports = handler;
// Raw request stream: server.js parses JSON itself with a 256KB cap.
module.exports.config = { api: { bodyParser: false } };
