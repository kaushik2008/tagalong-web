import { SCHEMA_SQL } from './schema.js';

// One SQL code path for both databases:
//   DATABASE_URL set  -> Supabase Postgres through node-postgres
//   otherwise (local) -> PGlite, an in-process Postgres, seeded with demo data on start
let ready;

export function getDb() {
  if (!ready) ready = init().catch((err) => { ready = null; throw err; });
  return ready;
}

/** Run a query and return its rows. */
export async function q(text, params = []) {
  const db = await getDb();
  return (await db.query(text, params)).rows;
}

/** Run `fn` inside a transaction. `fn` receives a `q(text, params)` bound to it. */
export async function tx(fn) {
  const db = await getDb();
  return db.tx(fn);
}

async function init() {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: pg } = await import('pg');
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const pool = new pg.Pool({
      connectionString: url,
      max: 3,
      ssl: local ? false : { rejectUnauthorized: false },
    });
    return {
      kind: 'pg',
      query: (text, params) => pool.query(text, params),
      exec: (sql) => pool.query(sql),
      end: () => pool.end(),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('begin');
          const out = await fn(async (text, params = []) => (await client.query(text, params)).rows);
          await client.query('commit');
          return out;
        } catch (err) {
          await client.query('rollback').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      },
    };
  }

  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is not set. The in-memory dev database is for local use only.');
  }

  const { PGlite } = await import('@electric-sql/pglite');
  const lite = new PGlite(process.env.PGLITE_DIR || undefined);
  await lite.exec(SCHEMA_SQL);
  const db = {
    kind: 'pglite',
    query: (text, params) => lite.query(text, params),
    exec: (sql) => lite.exec(sql),
    end: () => lite.close(),
    tx: (fn) => lite.transaction((t) => fn(async (text, params = []) => (await t.query(text, params)).rows)),
  };
  const { seed } = await import('./seed.js');
  const seeded = await seed(db);
  console.log(`[db] in-memory PGlite ready${seeded ? ' (demo data seeded)' : ''}`);
  return db;
}
