// Security regression tests: real server, real Postgres.
//   DATABASE_URL=postgres://... DATABASE_SSL=disable node --test backend/test/
// The database must already have 001_init.sql applied.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = 3999 + Math.floor(Math.random() * 500);
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = 'correct-horse-battery-staple';
let proc, logs = '';

function start(extraEnv) {
  const p = spawn(process.execPath, [join(HERE, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), JWT_SECRET: 'test-secret', GROQ_API_KEY: 'test', ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  p.stdout.on('data', (d) => (logs += d));
  p.stderr.on('data', (d) => (logs += d));
  return p;
}
async function up() {
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE + '/'); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start:\n' + logs);
}
const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const stamp = Date.now().toString(36);
async function register(name) {
  const r = await j('/api/auth/register', { method: 'POST', body: JSON.stringify({ username: name, password: 'longenough1' }) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token;
}

before(async () => { proc = start({ ADMIN_PASSWORD: ADMIN }); await up(); });
after(() => proc?.kill());

test('a user cannot read or write another user\'s conversation', async () => {
  const alice = await register('alice_' + stamp);
  const bob = await register('bob_' + stamp);
  const conv = await j('/api/chat/conversation', { method: 'POST', headers: { Authorization: 'Bearer ' + alice } });
  const id = conv.body.conversation_id;
  const read = await j(`/api/chat/history/${id}`, { headers: { Authorization: 'Bearer ' + bob } });
  assert.equal(read.status, 404);
  const write = await j('/api/chat/message', { method: 'POST', headers: { Authorization: 'Bearer ' + bob }, body: JSON.stringify({ conversation_id: id, content: 'hi' }) });
  assert.equal(write.status, 404);
  const own = await j(`/api/chat/history/${id}`, { headers: { Authorization: 'Bearer ' + alice } });
  assert.equal(own.status, 200);
});

test('registration rejects bad input with a clear 400, and names are case-insensitive', async () => {
  for (const body of [{ username: 'x', password: 'longenough1' }, { username: 'okname_' + stamp }, {}]) {
    const r = await j('/api/auth/register', { method: 'POST', body: JSON.stringify(body) });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  await register('Carol_' + stamp);
  const dup = await j('/api/auth/register', { method: 'POST', body: JSON.stringify({ username: 'carol_' + stamp, password: 'longenough1' }) });
  assert.equal(dup.status, 400);
});

test('admin: wrong password refused, right one works, password never logged', async () => {
  const wrong = await j('/api/admin/memories', { headers: { 'x-admin-password': 'nope' } });
  assert.equal(wrong.status, 403);
  const right = await j('/api/admin/memories', { headers: { 'x-admin-password': ADMIN } });
  assert.equal(right.status, 200, JSON.stringify(right.body));
  assert.ok(!logs.includes(ADMIN) && !logs.includes('nope'), 'admin passwords must never reach the logs');
});

test('admin delete without ids is a 400, not a crash', async () => {
  const r = await j('/api/admin/memories', { method: 'DELETE', headers: { 'x-admin-password': ADMIN }, body: JSON.stringify({}) });
  assert.equal(r.status, 400);
});

test('admin is closed (not open) when ADMIN_PASSWORD is unset', async () => {
  proc.kill();
  await new Promise((r) => proc.once('exit', r));
  proc = start({ ADMIN_PASSWORD: '' });
  await up();
  const r = await j('/api/admin/memories');
  assert.equal(r.status, 503);
});
