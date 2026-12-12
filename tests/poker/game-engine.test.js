// tests/poker/game-engine.test.js (appended — Task 10 hand history)
import { describe, test, expect, vi } from 'vitest';
import { GameEngine } from '../../server/poker/game-engine.js';
import { createDeck, shuffleDeck } from '../../server/poker/deck.js';

describe('GameEngine — hand history saving (Task 10)', () => {
  test('startHand generates server seed, client seed, and nonce', () => {
    const engine = new GameEngine(2, 10, 20);
    engine.startHand();

    expect(typeof engine.serverSeed).toBe('string');
    expect(engine.serverSeed.length).toBeGreaterThan(0);
    expect(typeof engine.clientSeed).toBe('string');
    expect(typeof engine.nonce).toBe('number');
  });

  test('startHand accepts provided seeds and nonce', () => {
    const engine = new GameEngine(2, 10, 20);
    engine.startHand({
      serverSeed: 'my-server-seed',
      clientSeed: 'my-client-seed',
      nonce: 42
    });

    expect(engine.serverSeed).toBe('my-server-seed');
    expect(engine.clientSeed).toBe('my-client-seed');
    expect(engine.nonce).toBe(42);
  });

  test('deck dealt by engine matches HMAC shuffle from the hand seeds', () => {
    const engine = new GameEngine(2, 10, 20);
    engine.startHand({
      serverSeed: 'verify-seed',
      clientSeed: 'verify-client',
      nonce: 7
    });

    const expected = shuffleDeck(
      createDeck(),
      'verify-seed',
      'verify-client',
      7
    );

    // Engine dealt: player 1 two cards, player 2 two cards, then burn, then 3 flop
    // The deck order must match the recomputed shuffle
    expect(engine.deck).toEqual(expected);
  });

  test('handNumber increments across hands', () => {
    const engine = new GameEngine(2, 10, 20);
    engine.startHand();
    expect(engine.handNumber).toBe(1);
    engine.startHand();
    expect(engine.handNumber).toBe(2);
  });

  test('saveHandHistory inserts one hand_history row with all verification data', async () => {
    const dbQuery = vi.fn().mockResolvedValue({ rows: [{ id: 99 }] });
    const engine = new GameEngine(2, 10, 20, { dbQuery, tableId: 'table-1' });
    engine.startHand({
      serverSeed: 'hist-server',
      clientSeed: 'hist-client',
      nonce: 3
    });
    engine.playerIds = [11, 22]; // db player ids for engine seats 1, 2

    // Play through a full hand to showdown
    engine.playerAction(1, 'call', 20);
    engine.playerAction(2, 'call', 20);
    engine.nextRound();
    engine.nextRound();
    engine.nextRound();
    const result = engine.showdown();

    const saved = await engine.saveHandHistory();

    expect(saved).toHaveLength(2); // one row per seated player
    expect(saved[0].id).toBe(99);
    expect(dbQuery).toHaveBeenCalledTimes(2);

    const [sql, params] = dbQuery.mock.calls[0];
    expect(sql).toContain('INSERT INTO hand_history');

    // param order: player_id, table_id, hand_number, server_seed_hash,
    // server_seed, client_seed, nonce, deck_order, community_cards, pots, winners
    expect(params[0]).toBe(11); // player_id = engine seat 1 → db player 11
    expect(params[1]).toBe('table-1');
    expect(params[2]).toBe(1); // hand_number
    // server_seed_hash must be sha256 of server_seed
    const crypto = await import('crypto');
    expect(params[3]).toBe(
      crypto.createHash('sha256').update('hist-server').digest('hex')
    );
    expect(params[4]).toBe('hist-server');
    expect(params[5]).toBe('hist-client');
    expect(params[6]).toBe(3);
    expect(JSON.parse(params[7])).toEqual(engine.deck);
    expect(JSON.parse(params[8])).toEqual(engine.communityCards);
    expect(JSON.parse(params[9])).toEqual(result.pots);
    expect(JSON.parse(params[10])).toEqual(result.winners);
  });

  test('saveHandHistory saves one row per seated player', async () => {
    const dbQuery = vi.fn().mockResolvedValue({ rows: [{ id: 1 }] });
    const engine = new GameEngine(2, 10, 20, { dbQuery, tableId: 'table-2' });
    engine.startHand();
    engine.playerIds = [11, 22];

    engine.playerAction(1, 'call', 20);
    engine.playerAction(2, 'call', 20);
    engine.nextRound();
    engine.nextRound();
    engine.nextRound();
    engine.showdown();

    const saved = await engine.saveHandHistory();

    // Two seated players → two rows
    expect(saved).toHaveLength(2);
    expect(dbQuery).toHaveBeenCalledTimes(2);

    const firstPlayerId = dbQuery.mock.calls[0][1][0];
    const secondPlayerId = dbQuery.mock.calls[1][1][0];
    expect(firstPlayerId).toBe(11);
    expect(secondPlayerId).toBe(22);
  });

  test('saveHandHistory is a no-op (returns empty) when dbQuery is absent', async () => {
    const engine = new GameEngine(2, 10, 20);
    engine.startHand();
    engine.playerAction(1, 'call', 20);
    engine.playerAction(2, 'call', 20);
    engine.nextRound();
    engine.nextRound();
    engine.nextRound();
    engine.showdown();

    const saved = await engine.saveHandHistory();
    expect(saved).toEqual([]);
  });
});