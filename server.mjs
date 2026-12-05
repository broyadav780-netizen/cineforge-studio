import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { planFilm, validateRequest, detectImpersonationRequest } from './src/planner.mjs';
import { createPostgresPlanStore } from './src/plan-store.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon' };
const SECURITY_HEADERS = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };
const MAX_BODY = 1_000_000;
const requestsByIp = new Map();
const WINDOW_MS = 60_000;
const WINDOW_LIMIT = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function hasValidAccessKey(req, accessKey) {
  if (!accessKey) return false;
  const provided = Buffer.from(req.headers?.authorization?.replace(/^Bearer\s+/i, '') || '');
  const expected = Buffer.from(accessKey);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function validPlan(plan) {
  return plan && typeof plan === 'object' && !Array.isArray(plan)
    && typeof plan.title === 'string' && typeof plan.genre === 'string' && typeof plan.budget === 'string'
    && Array.isArray(plan.scenes) && Array.isArray(plan.characters) && Array.isArray(plan.locations)
    && plan.consistency && typeof plan.consistency === 'object' && plan.provenance && typeof plan.provenance === 'object';
}

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_BODY) throw Object.assign(new Error('Request is too large. Keep the screenplay under 1 MB.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); }
  catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); }
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': MIME['.json'], 'cache-control': 'no-store', ...SECURITY_HEADERS });
  res.end(JSON.stringify(payload));
}

async function serveStatic(pathname, res) {
  const decoded = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  const target = normalize(join(PUBLIC, decoded.replace(/^[/\\]+/, '')));
  const relativePath = relative(PUBLIC, target);
  if (relativePath.startsWith(`..${sep}`) || relativePath === '..' || isAbsolute(relativePath)) return false;
  try {
    const data = await readFile(target);
    res.writeHead(200, { 'content-type': MIME[extname(target)] || 'application/octet-stream', ...SECURITY_HEADERS });
    res.end(data);
    return true;
  } catch { return false; }
}

export function createAppServer({ planStore = null, accessKey = process.env.CINEFORGE_ACCESS_KEY } = {}) {
  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const ip = req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const state = requestsByIp.get(ip);
    if (!state || now - state.startedAt > WINDOW_MS) requestsByIp.set(ip, { startedAt: now, count: 1 });
    else if (++state.count > WINDOW_LIMIT) return sendJson(res, 429, { error: 'Too many requests. Wait a moment and try again.' });
    if (req.method === 'GET' && url.pathname === '/api/health') {
      let database = false;
      if (planStore && accessKey) {
        try { database = await planStore.health(); } catch { database = false; }
      }
      return sendJson(res, 200, { ok: true, service: 'CineForge API', planner: process.env.OPENAI_API_KEY ? 'OpenAI-assisted' : 'local structured', database, version: '1.0.0' });
    }
    if (url.pathname.startsWith('/api/projects')) {
      if (!planStore || !accessKey) return sendJson(res, 503, { error: 'Saved plans are not configured for this deployment.' });
      if (!hasValidAccessKey(req, accessKey)) return sendJson(res, 401, { error: 'Enter the database access key configured by this deployment.' });
      try {
        if (req.method === 'GET' && url.pathname === '/api/projects') {
          return sendJson(res, 200, { ok: true, projects: await planStore.list() });
        }
        if (req.method === 'POST' && url.pathname === '/api/projects') {
          const payload = await readJson(req);
          if (!payload || !validPlan(payload.plan)) return sendJson(res, 400, { error: 'A complete CineForge plan is required.' });
          const project = await planStore.save({ id: randomUUID(), plan: payload.plan });
          return sendJson(res, 201, { ok: true, project });
        }
        const match = url.pathname.match(/^\/api\/projects\/([^/]+)$/);
        if (match && !UUID.test(match[1])) return sendJson(res, 400, { error: 'Project ID must be a UUID.' });
        if (match && req.method === 'GET') {
          const project = await planStore.get(match[1]);
          return project ? sendJson(res, 200, { ok: true, project }) : sendJson(res, 404, { error: 'Saved plan not found.' });
        }
        if (match && req.method === 'DELETE') {
          const removed = await planStore.remove(match[1]);
          return removed ? sendJson(res, 200, { ok: true }) : sendJson(res, 404, { error: 'Saved plan not found.' });
        }
      } catch (error) {
        console.error('Saved-plan storage error:', error.message);
        return sendJson(res, error.status || 500, { error: error.status ? error.message : 'Database request failed. Check the database connection and try again.' });
      }
      return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    if (req.method === 'POST' && url.pathname === '/api/plan') {
      try {
        const payload = await readJson(req);
        const input = validateRequest(payload);
        if (detectImpersonationRequest(`${input.script}\n${input.notes}`)) {
          return sendJson(res, 422, { error: 'CineForge cannot create or facilitate real-person impersonations. Rewrite the request with original fictional characters.' });
        }
        const plan = await planFilm(input);
        return sendJson(res, 200, { ok: true, plan });
      } catch (error) {
        return sendJson(res, error.status || 500, { error: error.message || 'The plan could not be generated.' });
      }
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const served = await serveStatic(url.pathname, res);
      if (served) return;
    }
    sendJson(res, 404, { error: 'Route not found.' });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 3000);
  const start = async () => {
    let planStore = null;
    if (process.env.DATABASE_URL) {
      if (!process.env.CINEFORGE_ACCESS_KEY || process.env.CINEFORGE_ACCESS_KEY.length < 32) {
        throw new Error('Set CINEFORGE_ACCESS_KEY to a random value of at least 32 characters when DATABASE_URL is configured.');
      }
      planStore = await createPostgresPlanStore(process.env.DATABASE_URL);
    }
    const server = createAppServer({ planStore });
    server.listen(port, () => console.log(`CineForge is running at http://localhost:${port}${planStore ? ' with PostgreSQL storage' : ' without database storage'}`));
    const shutdown = async () => { server.close(); await planStore?.close(); };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  };
  start().catch((error) => { console.error(`CineForge startup failed: ${error.message}`); process.exitCode = 1; });
}



