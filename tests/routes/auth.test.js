// tests/routes/auth.test.js
import { describe, test, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';

// Mock the database and redis before importing app
vi.mock('../../server/db.js', () => ({
  query: vi.fn(),
  pool: {}
}));

vi.mock('../../server/redis.js', () => ({
  getState: vi.fn(),
  setState: vi.fn(),
  redis: {}
}));

import { app } from '../../server/index.js';
import { query } from '../../server/db.js';
import { getState, setState } from '../../server/redis.js';

describe('POST /auth/signup', () => {
  beforeAll(() => {
    // Reset mocks before each test
    vi.clearAllMocks();
  });

  test('signup creates player with username + password', async () => {
    // Mock successful insert
    query.mockResolvedValueOnce({
      rows: [{
        id: 1,
        username: 'player1',
        email: null,
        gpg_public_key: null
      }]
    });

    const res = await request(app)
      .post('/auth/signup')
      .send({ username: 'player1', password: '***' })
      .expect(200);
    
    expect(res.body.token).toBeDefined();
    expect(res.body.player.username).toBe('player1');
    expect(res.body.player.email).toBeNull(); // Email optional
  });

  test('signup accepts optional email', async () => {
    // Mock successful insert
    query.mockResolvedValueOnce({
      rows: [{
        id: 2,
        username: 'player2',
        email: 'player2@example.com',
        gpg_public_key: null
      }]
    });

    const res = await request(app)
      .post('/auth/signup')
      .send({ username: 'player2', password: '***', email: 'player2@example.com' })
      .expect(200);
    
    expect(res.body.player.email).toBe('player2@example.com');
  });

  test('GPG login: challenge + verify', async () => {
    // Mock signup
    query.mockResolvedValueOnce({
      rows: [{
        id: 3,
        username: 'gpgplayer',
        email: null,
        gpg_public_key: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n...'
      }]
    });

    // Mock player lookup for challenge
    query.mockResolvedValueOnce({
      rows: [{ id: 3 }]
    });

    // Mock getState for challenge retrieval
    getState.mockResolvedValueOnce({
      challenge: 'abc123',
      timestamp: Date.now()
    });

    // Mock player lookup for verify
    query.mockResolvedValueOnce({
      rows: [{
        id: 3,
        username: 'gpgplayer',
        email: null,
        gpg_public_key: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n...'
      }]
    });

    // Player signs up with GPG public key
    const signup = await request(app)
      .post('/auth/signup')
      .send({ username: 'gpgplayer', password: '***', gpg_public_key: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n...' })
      .expect(200);
    
    // Request GPG challenge
    const challenge = await request(app)
      .post('/auth/gpg-challenge')
      .send({ username: 'gpgplayer' })
      .expect(200);
    
    expect(challenge.body.challenge).toBeDefined();
    
    // Player signs challenge (mock signature for test)
    const verify = await request(app)
      .post('/auth/gpg-verify')
      .send({ username: 'gpgplayer', signature: 'mock-signature' })
      .expect(200);
    
    expect(verify.body.token).toBeDefined();
  });
});