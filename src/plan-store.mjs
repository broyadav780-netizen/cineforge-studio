export async function createPostgresPlanStore(connectionString, { PoolClass } = {}) {
  const Pool = PoolClass || (await import('pg')).Pool;
  const pool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cineforge_plans (
      id uuid PRIMARY KEY,
      title text NOT NULL,
      genre text NOT NULL,
      budget text NOT NULL,
      plan jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await pool.query('CREATE INDEX IF NOT EXISTS cineforge_plans_created_at_idx ON cineforge_plans (created_at DESC)');

  return {
    async save({ id, plan }) {
      const result = await pool.query(
        'INSERT INTO cineforge_plans (id, title, genre, budget, plan) VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING id, title, genre, budget, created_at',
        [id, plan.title, plan.genre, plan.budget, JSON.stringify(plan)]
      );
      return result.rows[0];
    },
    async list() {
      const result = await pool.query('SELECT id, title, genre, budget, created_at FROM cineforge_plans ORDER BY created_at DESC LIMIT 50');
      return result.rows;
    },
    async get(id) {
      const result = await pool.query('SELECT id, title, genre, budget, plan, created_at FROM cineforge_plans WHERE id = $1', [id]);
      return result.rows[0] || null;
    },
    async remove(id) {
      const result = await pool.query('DELETE FROM cineforge_plans WHERE id = $1', [id]);
      return result.rowCount > 0;
    },
    async health() { await pool.query('SELECT 1'); return true; },
    async close() { await pool.end(); }
  };
}

