'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { COLLECTIONS, emptyDb, createStore } = require('../db.js');

/* In-memory fake Mongo client: same surface db.js uses. */
function fakeMongo(seed = {}) {
  const data = {}; const indexes = [];
  for (const c of COLLECTIONS) data[c] = (seed[c] || []).map(d => ({ _id: 'oid-' + d.id, ...d }));
  const collection = name => ({
    async createIndex(spec, opts) { indexes.push({ name, spec, opts }); return 'idx'; },
    find() { return { async toArray() { return data[name].map(d => ({ ...d })); } }; },
    async bulkWrite(ops) {
      for (const op of ops) {
        const { filter, update, upsert } = op.updateOne;
        const i = data[name].findIndex(d => d.id === filter.id);
        if (i >= 0) data[name][i] = { ...data[name][i], ...update.$set };
        else if (upsert) data[name].push({ _id: 'oid-' + filter.id, ...update.$set });
      }
      return { ok: 1 };
    },
    async deleteMany(q) {
      const keep = new Set(q.id.$nin);
      data[name] = data[name].filter(d => keep.has(d.id));
      return { deletedCount: 0 };
    }
  });
  const client = {
    connected: false, closed: false,
    async connect() { this.connected = true; },
    db(dbName) { assert.equal(dbName, 'launchable'); return { collection }; },
    async close() { this.closed = true; }
  };
  return { client, data, indexes, factory: uri => { assert.match(uri, /^mongodb/); return client; } };
}

test('file mode when MONGODB_URI unset: save/load roundtrip', async () => {
  const dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'launchable-db-')), 'db.json');
  const store = createStore({ uri: '', dataFile });
  assert.equal(store.mode, 'file'); assert.equal(store.persistent, false);
  const db = emptyDb();
  db.users.push({ id: 'u1', email: 'a@example.com' });
  db.waitlist.push({ id: 'w1', email: 'w@example.com', spot: 1 });
  await store.save(db);
  const loaded = await createStore({ uri: '', dataFile }).load();
  assert.equal(loaded.users[0].email, 'a@example.com');
  assert.equal(loaded.waitlist[0].spot, 1);
  assert.deepEqual(Object.keys(loaded).sort(), [...COLLECTIONS].sort());
});

test('mongodb mode: load strips _id, indexes created, all collections present', async () => {
  const fake = fakeMongo({ users: [{ id: 'u1', email: 'a@example.com', pass: 'salt:hash' }],
    projects: [{ id: 'p1', userId: 'u1', idea: 'bananas' }] });
  const store = createStore({ uri: 'mongodb+srv://fake', mongoClientFactory: fake.factory });
  assert.equal(store.mode, 'mongodb'); assert.equal(store.persistent, true);
  const db = await store.load();
  assert.deepEqual(Object.keys(db).sort(), [...COLLECTIONS].sort());
  assert.equal(db.users[0].email, 'a@example.com');
  assert.equal(db.users[0]._id, undefined);
  assert.equal(db.projects.length, 1);
  assert.ok(fake.indexes.some(i => i.name === 'users' && i.spec.email === 1 && i.opts.unique));
  assert.ok(fake.indexes.some(i => i.name === 'waitlist' && i.spec.email === 1 && i.opts.unique));
  assert.ok(fake.indexes.every(c => COLLECTIONS.includes(c.name)));
  assert.equal(store.status().ready, true);
  await store.close(); assert.equal(fake.client.closed, true);
});

test('mongodb mode: save upserts every collection and deletes removed docs', async () => {
  const fake = fakeMongo({ tasks: [{ id: 'old', userId: 'u1' }] });
  const store = createStore({ uri: 'mongodb+srv://fake', mongoClientFactory: fake.factory });
  const db = emptyDb();
  db.users.push({ id: 'u1', email: 'a@example.com' });
  db.projects.push({ id: 'p1', userId: 'u1' });
  db.tasks.push({ id: 't1', userId: 'u1', status: 'approved' });
  db.businesses.push({ id: 'b1', userId: 'u1', name: 'Biz' });
  db.products.push({ id: 'pr1', userId: 'u1', title: 'Banana' });
  db.orders.push({ id: 'o1', userId: 'u1', totalCents: 500 });
  db.waitlist.push({ id: 'w1', email: 'w@example.com', spot: 1 });
  db.integrations.push({ id: 'i1', userId: 'u1', provider: 'stripe' });
  db.events.push({ id: 'e1', userId: 'u1', type: 'visit' });
  await store.save(db);
  for (const c of COLLECTIONS) assert.equal(fake.data[c].length, 1, c);
  assert.equal(fake.data.tasks[0].id, 't1'); // 'old' deleted
  // update in place, then remove
  db.tasks[0].status = 'done'; db.orders = [];
  await store.save(db);
  assert.equal(fake.data.tasks[0].status, 'done');
  assert.equal(fake.data.orders.length, 0);
  // reload through a fresh store sees persisted data (restart survival)
  const reloaded = await createStore({ uri: 'mongodb+srv://fake', mongoClientFactory: fake.factory }).load();
  assert.equal(reloaded.users[0].email, 'a@example.com');
  assert.equal(reloaded.products[0].title, 'Banana');
});

test('mongodb mode: concurrent saves serialize, last snapshot wins', async () => {
  const fake = fakeMongo();
  const store = createStore({ uri: 'mongodb+srv://fake', mongoClientFactory: fake.factory });
  const a = emptyDb(); a.events.push({ id: 'e1', userId: 'u1' });
  const b = emptyDb(); b.events.push({ id: 'e1', userId: 'u1' }, { id: 'e2', userId: 'u1' });
  await Promise.all([store.save(a), store.save(b)]);
  assert.equal(fake.data.events.length, 2);
});
