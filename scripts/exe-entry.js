/* Windows exe entry (Node SEA): embedded frontend assets, local data + secret
   persisted next to where the exe is run from. */
'use strict';
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
global.__LAUNCHABLE_ASSETS__ = require('./assets.generated.js');
if (!process.env.DATA_FILE) process.env.DATA_FILE = path.join(process.cwd(), 'launchable-data.json');
if (!process.env.AUTH_SECRET) {
  const f = path.join(process.cwd(), '.launchable-secret');
  try { process.env.AUTH_SECRET = fs.readFileSync(f, 'utf8').trim(); }
  catch { process.env.AUTH_SECRET = crypto.randomBytes(32).toString('hex');
    try { fs.writeFileSync(f, process.env.AUTH_SECRET, { mode: 0o600 }); } catch {} }
}
require('../bin/launchable.js');
