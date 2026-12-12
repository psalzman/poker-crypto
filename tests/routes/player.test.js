// tests/routes/player.test.js
import { describe, test, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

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
import { createDeck, shuffleDeck } from '../../server/poker/deck.js';

describe('GET /player/hands', () => {
  let token;
  const playerId = 1;

  beforeAll(() => {
    vi.clearAllMocks();
    token = jwt.sign(
      { playerId, username: 'player1' },
      process.env.JWT_SECRET || 'dev-secret',
      { expiresIn: '7d' }
    );
  });

  test('returns last 50 hands for the authenticated player', async () => {
    // Mock player lookup for requireAuth (first query call)
    query.mockResolvedValueOnce({
      rows: [{ id: playerId, username: 'player1', email: null, gpg_public_key: null }]
    });

    // Mock hand history query
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 2,
          player_id: playerId,
          table_id: 'table-1',
          hand_number: 2,
          community_cards: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'],
          pots: [100],
          winners: [1],
          created_at: '2026-12-12T10:00:00Z'
        },
        {
          id: 1,
          player_id: playerId,
          table_id: 'table-1',
          hand_number: 1,
          community_cards: ['2c', '3d', '5h', '7s', '9c'],
          pots: [50],
          winners: [2],
          created_at: '2026-12-12T09:00:00Z'
        }
      ]
    });

    const res = await request(app)
      .get('/player/hands')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.hands).toHaveLength(2);
    expect(res.body.hands[0].hand_number).toBe(2);

    // Verify the query filtered by player and limited to 50
    const historyCall = query.mock.calls[query.mock.calls.length - 1];
    expect(historyCall[0]).toContain('FROM hand_history');
    expect(historyCall[0]).toContain('LIMIT');
    expect(historyCall[1]).toContain(playerId);
    expect(historyCall[1]).toContain(50);
  });

  test('respects custom limit query param', async () => {
    query.mockResolvedValueOnce({
      rows: [{ id: playerId, username: 'player1', email: null, gpg_public_key: null }]
    });
    query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .get('/player/hands?limit=10')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const historyCall = query.mock.calls[query.mock.calls.length - 1];
    expect(historyCall[1]).toContain(10);
    expect(res.body.hands).toEqual([]);
  });

  test('requires authentication', async () => {
    const res = await request(app).get('/player/hands').expect(401);
    expect(res.body.error).toBeDefined();
  });
});

describe('GET /player/hands/:id/verify', () => {
  let token;
  const playerId = 1;

  // Real deck order from the HMAC shuffle, so verification.matches is true
  const realDeck = shuffleDeck(createDeck(), 'server-seed-abc', 'client-seed-xyz', 3);

  const sampleHand = {
    id: 5,
    player_id: playerId,
    table_id: 'table-1',
    hand_number: 3,
    server_seed_hash: 'a'.repeat(64),
    server_seed: 'server-seed-abc',
    client_seed: 'client-seed-xyz',
    nonce: 3,
    deck_order: JSON.stringify(realDeck),
    community_cards: JSON.stringify(['Ah', 'Kh', 'Qh', 'Jh', 'Th']),
    pots: JSON.stringify([100, 50]),
    winners: JSON.stringify([1]),
    created_at: '2026-12-12T10:00:00Z'
  };

  beforeAll(() => {
    vi.clearAllMocks();
    token = jwt.sign(
      { playerId, username: 'player1' },
      process.env.JWT_SECRET || 'dev-secret',
      { expiresIn: '7d' }
    );
  });

  test('returns hand details + verification data', async () => {
    // requireAuth lookup
    query.mockResolvedValueOnce({
      rows: [{ id: playerId, username: 'player1', email: null, gpg_public_key: null }]
    });
    // hand lookup
    query.mockResolvedValueOnce({ rows: [sampleHand] });

    const res = await request(app)
      .get('/player/hands/5/verify')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.hand.id).toBe(5);
    expect(res.body.hand.server_seed).toBe('server-seed-abc');
    expect(res.body.hand.client_seed).toBe('client-seed-xyz');
    expect(res.body.hand.nonce).toBe(3);
    // Verification block: recomputed shuffle must match stored deck order
    expect(res.body.verification.recomputed_deck).toEqual(JSON.parse(sampleHand.deck_order));
    expect(res.body.verification.matches).toBe(true);
    // Seed hash must be sha256 of the revealed server seed
    const crypto = await import('crypto');
    expect(res.body.verification.server_seed_hash).toBe(
      crypto.createHash('sha256').update('server-seed-abc').digest('hex')
    );
  });

  test('returns 404 for hand belonging to another player', async () => {
    query.mockResolvedValueOnce({
      rows: [{ id: playerId, username: 'player1', email: null, gpg_public_key: null }]
    });
    query.mockResolvedValueOnce({ rows: [] }); // no hand for this player

    const res = await request(app)
      .get('/player/hands/99/verify')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);

    expect(res.body.error).toBeDefined();
  });

  test('verification fails when stored deck order was tampered with', async () => {
    query.mockResolvedValueOnce({
      rows: [{ id: playerId, username: 'player1', email: null, gpg_public_key: null }]
    });
    const tampered = {
      ...sampleHand,
      // Same seeds but wrong deck order (swap first two cards)
      deck_order: JSON.stringify(['c1', 'c0', ...Array.from({ length: 50 }, (_, i) => `c${i + 2}`)])
    };
    query.mockResolvedValueOnce({ rows: [tampered] });

    const res = await request(app)
      .get('/player/hands/5/verify')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.verification.matches).toBe(false);
  });
});