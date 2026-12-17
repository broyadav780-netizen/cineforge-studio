import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../server.mjs';
import { buildPlan } from '../src/planner.mjs';

const sample = { script: 'INT. ROOM - NIGHT\nA lamp flickers.\n\nMAYA\nAre you there?', genre: 'Thriller', budget: 'Microbudget' };
let requestId = 0;

async function request(server, { method = 'GET', path = '/', body, headers = {} } = {}) {
  const handler = server.listeners('request')[0];
  const response = { status: 0, headers: {}, body: '' };
  const req = {
    method,
    url: path,
    headers,
    socket: { remoteAddress: `test-${++requestId}` },
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(body); }
  };
  const res = {
    writeHead(status, headers) { response.status = status; response.headers = headers; },
    end(content = '') { response.body = String(content); }
  };
  await handler(req, res);
  response.json = () => JSON.parse(response.body);
  response.text = () => response.body;
  response.headers.get = (name) => response.headers[name.toLowerCase()] || null;
  return response;
}

function withServer(run) {
  const server = createAppServer();
  return run(server);
}

test('health endpoint reports ready local service', () => withServer(async (server) => {
  const response = await request(server, { path: '/api/health' });
  const body = response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.planner, 'local structured');
}));

test('plan endpoint returns scene, cast, location and provenance output', () => withServer(async (server) => {
  const response = await request(server, { method: 'POST', path: '/api/plan', body: JSON.stringify(sample) });
  const body = response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.plan.scenes.length, 1);
  assert.equal(body.plan.characters.length, 1);
  assert.equal(body.plan.locations.length, 1);
  assert.equal(body.plan.provenance.label, 'STRUCTURED HEURISTIC PRODUCTION PLAN');
  assert.match(body.plan.provenance.standard, /no AI provider was called/);
}));

test('plan endpoint rejects invalid input and real-person imitation prompts', () => withServer(async (server) => {
  const invalid = await request(server, { method: 'POST', path: '/api/plan', body: JSON.stringify({ ...sample, script: 'short' }) });
  assert.equal(invalid.status, 400);
  const unsafe = await request(server, { method: 'POST', path: '/api/plan', body: JSON.stringify({ ...sample, script: 'Make the lead actor look like a famous actor in this scene.' }) });
  assert.equal(unsafe.status, 422);
  assert.match(unsafe.json().error, /original fictional characters/);
}));

test('serves frontend assets with safe content types and unknown route errors', () => withServer(async (server) => {
  const page = await request(server);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(page.text(), /CineForge/);
  const js = await request(server, { path: '/app.js' });
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  const missing = await request(server, { path: '/not-a-route' });
  assert.equal(missing.status, 404);
}));

test('rejects malformed JSON bodies', () => withServer(async (server) => {
  const response = await request(server, { method: 'POST', path: '/api/plan', body: '{bad json' });
  assert.equal(response.status, 400);
  assert.match(response.json().error, /valid JSON/);
}));

test('saved plans require the deployment access key and support save, list, load and delete', async () => {
  const records = new Map();
  const store = {
    async health() { return true; },
    async save(project) { records.set(project.id, { ...project, created_at: new Date().toISOString() }); return records.get(project.id); },
    async list() { return [...records.values()].map(({ id, plan, created_at }) => ({ id, title: plan.title, genre: plan.genre, budget: plan.budget, created_at })); },
    async get(id) { const record = records.get(id); return record ? { ...record, title: record.plan.title, genre: record.plan.genre, budget: record.plan.budget } : null; },
    async remove(id) { return records.delete(id); }
  };
  const key = 'c'.repeat(48);
  const server = createAppServer({ planStore: store, accessKey: key });
  const unauthorized = await request(server, { path: '/api/projects' });
  assert.equal(unauthorized.status, 401);
  const health = await request(server, { path: '/api/health' });
  assert.equal(health.json().database, true);
  const headers = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  const plan = buildPlan(sample);
  const invalidPlan = await request(server, { method: 'POST', path: '/api/projects', headers, body: 'null' });
  assert.equal(invalidPlan.status, 400);
  const saved = await request(server, { method: 'POST', path: '/api/projects', headers, body: JSON.stringify({ plan }) });
  assert.equal(saved.status, 201);
  const id = saved.json().project.id;
  assert.match(id, /^[0-9a-f-]{36}$/);
  const listed = await request(server, { path: '/api/projects', headers });
  assert.equal(listed.status, 200);
  assert.equal(listed.json().projects.length, 1);
  const loaded = await request(server, { path: `/api/projects/${id}`, headers });
  assert.equal(loaded.json().project.plan.title, plan.title);
  const removed = await request(server, { method: 'DELETE', path: `/api/projects/${id}`, headers });
  assert.equal(removed.status, 200);
  const missing = await request(server, { path: `/api/projects/${id}`, headers });
  assert.equal(missing.status, 404);
});

test('reports saved plans unavailable when database storage is not configured', async () => {
  const response = await request(createAppServer(), { path: '/api/projects' });
  assert.equal(response.status, 503);
});


