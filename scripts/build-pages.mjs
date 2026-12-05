import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const sourcePath = new URL('src/planner.mjs', root);
const outputPath = new URL('public/local-planner.mjs', root);
const source = await readFile(sourcePath, 'utf8');
const providerBoundary = source.indexOf('\nfunction cleanString(value, fallback');
if (providerBoundary < 0) throw new Error('Could not find the server-only AI provider boundary in src/planner.mjs.');
const browserPlanner = source.slice(0, providerBoundary).trimEnd();
if (!browserPlanner.includes('export function buildPlan') || browserPlanner.includes('process.env')) {
  throw new Error('The browser planner must export buildPlan and must not depend on server environment variables.');
}
await writeFile(outputPath, `${browserPlanner}\n`, 'utf8');
console.log(`Built ${fileURLToPath(outputPath)} from the shared local planning logic.`);

