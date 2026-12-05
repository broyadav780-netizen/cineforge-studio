import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { planFilm, validateRequest, detectImpersonationRequest } from './src/planner.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon' };
const SECURITY_HEADERS = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };
const MAX_BODY = 1_000_000;
const requestsByIp = new Map();
const WINDOW_MS = 60_000;
const WINDOW_LIMIT = 30;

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

export function createAppServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const ip = req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const state = requestsByIp.get(ip);
    if (!state || now - state.startedAt > WINDOW_MS) requestsByIp.set(ip, { startedAt: now, count: 1 });
    else if (++state.count > WINDOW_LIMIT) return sendJson(res, 429, { error: 'Too many requests. Wait a moment and try again.' });
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'CineForge API', planner: process.env.OPENAI_API_KEY ? 'OpenAI-assisted' : 'local structured', version: '1.0.0' });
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
  createAppServer().listen(port, () => console.log(`CineForge is running at http://localhost:${port}`));
}


