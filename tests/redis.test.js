// tests/redis.test.js
import { describe, test, expect } from 'vitest';

describe('server/redis', () => {
  test('exports redis client and state helpers', async () => {
    const { redis, getState, setState } = await import('../server/redis.js');
    expect(redis).toBeDefined();
    expect(typeof redis.get).toBe('function');
    expect(typeof redis.set).toBe('function');
    expect(typeof getState).toBe('function');
    expect(typeof setState).toBe('function');
  });
});