// Creates the tables on the database in DATABASE_URL (Supabase). Safe to run again.
//   npm run db:setup          tables only
//   npm run db:seed           tables + demo data (only if the users table is empty)
import 'dotenv/config';
import { getDb } from '../db.js';
import { SCHEMA_SQL } from '../schema.js';
import { seed } from '../seed.js';

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL in .env first (Supabase > Project Settings > Database).');
  process.exit(1);
}
const db = await getDb();
await db.exec(SCHEMA_SQL);
console.log('Tables are ready.');
if (process.argv.includes('--seed')) {
  console.log((await seed(db)) ? 'Demo data inserted.' : 'Skipped seeding: the users table is not empty.');
}
await db.end();
