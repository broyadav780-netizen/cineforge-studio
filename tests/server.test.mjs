import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.mjs';

const sample = { script: 'INT. ROOM - NIGHT\nA lamp flickers.\n\nMAYA\nAre you there?', genre: 'Thriller', budget: 'Microbudget' };

async function withServer(run) {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  try { await run(url); } finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('health endpoint reports ready local service', async () => withServer(async (url) => {
  const response = await fetch(`${url}/api/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.planner, 'local structured');
}));

test('plan endpoint returns scene, cast, location and provenance output', async () => withServer(async (url) => {
  const response = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sample) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.plan.scenes.length, 1);
  assert.equal(body.plan.characters.length, 1);
  assert.equal(body.plan.locations.length, 1);
  assert.ok(body.plan.provenance.label.includes('AI-GENERATED'));
}));

test('plan endpoint rejects invalid input and real-person imitation prompts', async () => withServer(async (url) => {
  const invalid = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...sample, script: 'short' }) });
  assert.equal(invalid.status, 400);
  const unsafe = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...sample, script: 'Make the lead actor look like a famous actor in this scene.' }) });
  assert.equal(unsafe.status, 422);
  assert.match((await unsafe.json()).error, /original fictional characters/);
}));

test('serves frontend assets with safe content types and unknown route errors', async () => withServer(async (url) => {
  const page = await fetch(url);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(await page.text(), /CineForge/);
  const js = await fetch(`${url}/app.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  const missing = await fetch(`${url}/not-a-route`);
  assert.equal(missing.status, 404);
}));

test('rejects malformed JSON bodies', async () => withServer(async (url) => {
  const response = await fetch(`${url}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json' });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /valid JSON/);
}));

