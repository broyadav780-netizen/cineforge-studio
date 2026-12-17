import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRequest, parseScreenplay, extractCharacters, buildPlan, detectImpersonationRequest, planFilm } from '../src/planner.mjs';

const script = `INT. CAFE - NIGHT\nMAYA sets two cups down.\n\nMAYA\nYou came back.\n\nARUN\nI said I would.\n\nEXT. CAFE ALLEY - DAWN\nArun steps into the rain.`;
const input = { script, genre: 'Drama', budget: 'Microbudget', title: 'The Return', notes: '' };

test('validates required screenplay, genre, budget and input limits', () => {
  assert.deepEqual(validateRequest(input), input);
  assert.throws(() => validateRequest({ ...input, script: 'too short' }), /at least 30/);
  assert.throws(() => validateRequest({ ...input, genre: '' }), /Choose a genre/);
  assert.throws(() => validateRequest({ ...input, budget: '' }), /budget/);
  assert.throws(() => validateRequest({ ...input, script: 'x'.repeat(100001) }), /too long/);
  assert.throws(() => validateRequest(null), /JSON object/);
});

test('parses scene headings, interiors, time and action into ordered scenes', () => {
  const scenes = parseScreenplay(script);
  assert.equal(scenes.length, 2);
  assert.equal(scenes[0].locationText, 'CAFE');
  assert.equal(scenes[0].interior, true);
  assert.equal(scenes[0].timeOfDay, 'NIGHT');
  assert.equal(scenes[1].interior, false);
  assert.equal(scenes[1].timeOfDay, 'DAWN');
});

test('extracts screenplay character cues and uses safe fallback', () => {
  const scenes = parseScreenplay(script);
  assert.deepEqual(extractCharacters(scenes), ['MAYA', 'ARUN']);
  assert.deepEqual(extractCharacters([{ text: 'Someone walks into the room.' }]), ['Lead Character']);
});

test('builds a complete, consistently locked plan with provenance', () => {
  const plan = buildPlan(input, { now: new Date('2026-12-05T00:00:00.000Z') });
  assert.equal(plan.title, 'The Return');
  assert.equal(plan.scenes.length, 2);
  assert.equal(plan.locations.length, 2);
  assert.equal(plan.characters.length, 2);
  assert.equal(new Set(plan.characters.map((actor) => actor.lock)).size, 2);
  assert.ok(plan.characters.every((actor) => actor.personality && actor.emotionalArc && Array.isArray(actor.relationships)));
  assert.ok(plan.characters[0].relationships.some((relationship) => relationship.includes('ARUN')));
  assert.equal(plan.scenes[0].shots.length, 3);
  assert.ok(plan.scenes[0].generationPrompt.includes('AI-GENERATED'));
  assert.equal(plan.provenance.label, 'STRUCTURED HEURISTIC PRODUCTION PLAN');
  assert.match(plan.provenance.standard, /no AI provider was called/);
  assert.ok(plan.consistency.checks.some((item) => item.check === 'Synthetic cast identity'));
});

test('uses a safe single-scene fallback when headings are absent', () => {
  const scenes = parseScreenplay('A person enters a room and makes a difficult choice.');
  assert.equal(scenes.length, 1);
  assert.match(scenes[0].heading, /SCRIPT EXCERPT/);
});

test('detects requests for real-person imitation and permits original character prompts', () => {
  assert.equal(detectImpersonationRequest('Make the lead look like a famous actor'), true);
  assert.equal(detectImpersonationRequest('Use an original fictional performer'), false);
});

test('uses local structured planner when no provider key is configured', async () => {
  const plan = await planFilm(input, { apiKey: '' });
  assert.equal(plan.mode, 'local-structured');
});

test('merges AI output only into matching plan structure and keeps locks', async () => {
  const baseline = buildPlan(input);
  const remote = {
    summary: 'Two quiet scenes build toward a choice.',
    characters: baseline.characters.map((actor) => ({ name: actor.name, faceAndBody: 'Original fictional face with visible skin texture.', personality: 'Thoughtful, guarded, and curious.', emotionalArc: 'Moves from reluctance to a clear decision.', relationships: ['Shares a quiet history with ARUN.'] })),
    scenes: baseline.scenes.map((scene) => ({ number: scene.number, mood: 'Quiet tension', action: 'Maya waits as rain moves over the glass.', shots: [{ setup: 'Master', angle: 'Wide', lens: '32 mm', movement: 'Slow push', purpose: 'Hold geography.' }] })),
    locations: baseline.locations.map((location) => ({ number: location.scene, city: 'Kolkata, India', realWorldMatch: 'A permitted north Kolkata cafe interior' }))
  };
  const plan = await planFilm(input, { apiKey: 'test-key', fetchImpl: async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(remote) } }] }) }) });
  assert.equal(plan.mode, 'ai-assisted');
  assert.equal(plan.scenes[0].mood, 'Quiet tension');
  assert.equal(plan.scenes[0].shots.length, 1);
  assert.equal(plan.locations[0].city, 'Kolkata, India');
  assert.equal(plan.characters[0].personality, 'Thoughtful, guarded, and curious.');
  assert.deepEqual(plan.characters[0].relationships, ['Shares a quiet history with ARUN.']);
  assert.deepEqual(plan.characters.map((actor) => actor.lock), baseline.characters.map((actor) => actor.lock));
  assert.equal(plan.provenance.label, 'AI-ASSISTED PRODUCTION PLAN');
  assert.match(plan.provenance.standard, /enriched by the server-configured AI provider/);
  assert.ok(plan.provenance.note.includes('sent to the server-configured AI provider'));
});

test('reports provider errors without exposing keys', async () => {
  await assert.rejects(() => planFilm(input, { apiKey: 'secret-key', fetchImpl: async () => ({ ok: false, status: 401 }) }), (error) => error.status === 502 && !error.message.includes('secret-key'));
});


