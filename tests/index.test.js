// tests/index.test.js
import { describe, test, expect } from 'vitest';
import request from 'supertest';

describe('server/index', () => {
  test('express app responds to health check', async () => {
    const { app } = await import('../server/index.js');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('GET /lobby returns real table states', async () => {
    const { app } = await import('../server/index.js');
    const res = await request(app).get('/lobby');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('tables');
    expect(Array.isArray(res.body.tables)).toBe(true);
  });
});