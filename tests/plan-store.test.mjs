import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostgresPlanStore } from '../src/plan-store.mjs';

test('PostgreSQL adapter initializes schema and uses parameterized saved-plan operations', async () => {
  const calls = [];
  class FakePool {
    constructor(options) { this.options = options; }
    async query(sql, values = []) {
      calls.push({ sql, values });
      if (sql.includes('RETURNING')) return { rows: [{ id: values[0], title: values[1], genre: values[2], budget: values[3], created_at: 'now' }] };
      if (sql.startsWith('SELECT id, title, genre, budget, created_at')) return { rows: [{ id: 'plan-id', title: 'Test', created_at: 'now' }] };
      if (sql.startsWith('SELECT id, title, genre, budget, plan')) return { rows: [{ id: values[0], plan: { title: 'Test' } }] };
      if (sql.startsWith('DELETE')) return { rowCount: 1 };
      return { rows: [] };
    }
    async end() { this.ended = true; }
  }
  const store = await createPostgresPlanStore('postgres://user:pass@localhost/db', { PoolClass: FakePool });
  const plan = { title: 'Test', genre: 'Drama', budget: 'Microbudget' };
  const saved = await store.save({ id: 'plan-id', plan });
  assert.equal(saved.id, 'plan-id');
  assert.equal((await store.list()).length, 1);
  assert.equal((await store.get('plan-id')).plan.title, 'Test');
  assert.equal(await store.remove('plan-id'), true);
  assert.equal(await store.health(), true);
  await store.close();
  assert.match(calls[0].sql, /CREATE TABLE IF NOT EXISTS cineforge_plans/);
  assert.match(calls[1].sql, /CREATE INDEX IF NOT EXISTS cineforge_plans_created_at_idx/);
  assert.deepEqual(calls.find((call) => call.sql.includes('RETURNING')).values, ['plan-id', 'Test', 'Drama', 'Microbudget', JSON.stringify(plan)]);
  assert.ok(calls.filter((call) => call.sql.includes('WHERE id = $1')).every((call) => !call.sql.includes('plan-id')));
});

