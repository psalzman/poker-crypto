import pg from 'pg';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://poker:***@localhost:5432/poker',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

export async function query(text, params) {
  return pool.query(text, params);
}

export async function runMigrations() {
  const migrationsDir = join(__dirname, '..', 'db', 'migrations');
  
  if (!existsSync(migrationsDir)) {
    console.log(`Migrations directory not found at ${migrationsDir}`);
    return;
  }
  
  // Create migrations tracking table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
    )
  `);
  
  // Get already-applied migrations
  const { rows: applied } = await pool.query('SELECT name FROM _migrations');
  const appliedSet = new Set(applied.map(r => r.name));
  
  // Get migration files sorted by name
  const files = readdirSync(migrationsDir).sort();
  
  for (const file of files) {
    if (!file.endsWith('.sql')) continue;
    if (appliedSet.has(file)) continue;
    
    const sql = readFileSync(join(migrationsDir, file), 'utf8');
    console.log(`Running migration: ${file}`);
    await pool.query(sql);
    await pool.query('INSERT INTO _migrations (name) VALUES ($1)', [file]);
  }
  
  console.log(`Migrations complete (${appliedSet.size} previously applied)`);
}

export { pool };