// tests/db.test.js
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';

// We test against a real PostgreSQL connection.
// For unit-level testing without Docker, we test the module structure.
describe('server/db', () => {
  test('exports pool and query function', async () => {
    const { pool, query } = await import('../server/db.js');
    expect(pool).toBeDefined();
    expect(pool instanceof Pool).toBe(true);
    expect(typeof query).toBe('function');
  });
});