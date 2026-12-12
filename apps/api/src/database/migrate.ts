import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { required } from '../server/config.ts';

// Repo-root database/migrations (the local Docker Postgres bootstrap track).
// Hosted Supabase migrations live separately in supabase/migrations.
const migrationsDir = path.resolve(import.meta.dirname, '../../../../database/migrations');

const client = new Client({ connectionString: required('DATABASE_URL') });
await client.connect();

await client.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )
`);

const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
const applied = new Set(rows.map((row) => row.name));
const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();

let count = 0;
for (const file of files) {
  if (applied.has(file)) continue;
  const sql = await readFile(path.join(migrationsDir, file), 'utf8');
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    await client.query('COMMIT');
    count += 1;
    console.log(`applied ${file}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

await client.end();
console.log(count === 0 ? 'database is up to date' : `applied ${count} migration(s)`);
