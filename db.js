/* Launchable persistence.
   - MONGODB_URI set  -> MongoDB Atlas (persistent). Collections are loaded
     into memory on first API request and every save is written through
     (upsert changed docs, delete removed docs) before the response.
   - MONGODB_URI unset -> atomic JSON file DB (local/demo, ephemeral on
     serverless). Same in-memory shape either way.
   The Mongo client factory is injectable for tests. */
'use strict';
const fs = require('fs');
const path = require('path');

const COLLECTIONS = ['users', 'projects', 'tasks', 'businesses', 'products', 'orders', 'waitlist', 'integrations', 'events'];
const emptyDb = () => Object.fromEntries(COLLECTIONS.map(c => [c, []]));
const clone = v => JSON.parse(JSON.stringify(v));
const stripId = doc => { const { _id, ...rest } = doc || {}; return rest; };

function loadFileDb(dataFile) {
  const db = emptyDb();
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    for (const k of COLLECTIONS) if (Array.isArray(parsed[k])) db[k] = parsed[k];
  } catch (e) { if (e.code !== 'ENOENT') console.error('db load failed, starting empty:', e.message); }
  return db;
}
function saveFileDb(dataFile, db) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  const tmp = dataFile + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, dataFile);
}

function defaultMongoFactory(uri) {
  // Lazy require so file mode stays zero-dependency at runtime.
  const { MongoClient } = require('mongodb');
  return new MongoClient(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 });
}

function createStore(opts = {}) {
  const uri = opts.uri != null ? opts.uri : (process.env.MONGODB_URI || '');
  const dbName = opts.dbName || process.env.MONGODB_DB || 'launchable';
  const dataFile = opts.dataFile;
  const factory = opts.mongoClientFactory || defaultMongoFactory;

  if (!uri) {
    return {
      mode: 'file', persistent: false,
      async load() { return loadFileDb(dataFile); },
      async save(db) { saveFileDb(dataFile, db); },
      async close() {},
      status() { return { mode: 'file', persistent: false, ready: true }; }
    };
  }

  let client = null, mongoDb = null, ready = false, queue = Promise.resolve();
  async function connect() {
    if (mongoDb) return mongoDb;
    client = factory(uri);
    await client.connect();
    mongoDb = client.db(dbName);
    // Indexes: unique id everywhere, unique emails, per-user lookups.
    for (const c of COLLECTIONS) {
      const col = mongoDb.collection(c);
      await col.createIndex({ id: 1 }, { unique: true });
      if (c === 'users' || c === 'waitlist') await col.createIndex({ email: 1 }, { unique: true });
      if (!['users', 'waitlist'].includes(c)) await col.createIndex({ userId: 1 });
    }
    ready = true;
    return mongoDb;
  }
  async function persist(db) {
    const snapshot = clone(db);
    const run = async () => {
      const mdb = await connect();
      for (const c of COLLECTIONS) {
        const docs = snapshot[c] || [];
        const col = mdb.collection(c);
        if (docs.length) {
          await col.bulkWrite(docs.map(d => ({
            updateOne: { filter: { id: d.id }, update: { $set: stripId(d) }, upsert: true }
          })), { ordered: false });
        }
        await col.deleteMany({ id: { $nin: docs.map(d => d.id) } });
      }
    };
    queue = queue.then(run, run);
    return queue;
  }
  return {
    mode: 'mongodb', persistent: true,
    async load() {
      const mdb = await connect();
      const db = emptyDb();
      for (const c of COLLECTIONS) {
        db[c] = (await mdb.collection(c).find({}).toArray()).map(stripId);
      }
      return db;
    },
    save: persist,
    async close() { if (client) await client.close(); client = null; mongoDb = null; ready = false; },
    status() { return { mode: 'mongodb', persistent: true, ready }; }
  };
}

module.exports = { COLLECTIONS, emptyDb, createStore, loadFileDb, saveFileDb, stripId };
