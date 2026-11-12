import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool, transaction } from './pool.ts';

/**
 * Where server/migrations is depends on how the code runs: from source this file is
 * server/src/db/migrate.ts (two levels down), but `npm run build` bundles it into
 * server/dist/server.js (one level down), where import.meta.url is the bundle. Try both, and let
 * MIGRATIONS_DIR (relative to the working directory) override for a deployment that ships the
 * bundle somewhere else. Resolved on first use, so importing this module never touches the disk.
 */
export function resolveMigrationsDir(): string {
  const override = process.env.MIGRATIONS_DIR;
  if (override) {
    const dir = resolve(override);
    if (!existsSync(dir)) throw new Error(`MIGRATIONS_DIR does not exist: ${dir}`);
    return dir;
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [join(here, '../../migrations'), join(here, '../migrations')];
  const found = candidates.find((dir) => existsSync(dir));
  if (!found) {
    throw new Error(`migrations folder not found; tried ${candidates.join(', ')}. Set MIGRATIONS_DIR to point at it.`);
  }
  return found;
}

/**
 * Plain numbered .sql files, applied in order, recorded in a table. No DSL to
 * learn and the migration you review is the SQL that runs.
 */
const MIGRATE_LOCK = 727_272;

export async function migrate(): Promise<string[]> {
  // Two processes migrating the same database at once (two test files, two
  // replicas booting) would each try to apply the same file. The advisory
  // lock makes the second wait and then find nothing left to do.
  const guard = await pool.connect();
  await guard.query('SELECT pg_advisory_lock($1)', [MIGRATE_LOCK]);
  try {
    return await migrateLocked();
  } finally {
    await guard.query('SELECT pg_advisory_unlock($1)', [MIGRATE_LOCK]);
    guard.release();
  }
}

async function migrateLocked(): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const migrationsDir = resolveMigrationsDir();
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const { rows } = await pool.query<{ name: string }>('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.name));

  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(join(migrationsDir, file), 'utf8');

    // Each migration is its own transaction, so a failure half-way leaves the
    // schema at the last good migration rather than somewhere in between.
    await transaction(async (db) => {
      await db.query(sql);
      await db.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    });

    ran.push(file);
    console.log(`[migrate] applied ${file}`);
  }

  if (ran.length === 0) console.log('[migrate] up to date');
  return ran;
}
