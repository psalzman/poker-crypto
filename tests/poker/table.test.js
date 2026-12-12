// tests/poker/table.test.js
import { describe, test, expect, vi } from 'vitest';
import { Table } from '../../server/poker/table.js';

describe('Table — constructor', () => {
  test('creates table with id, blinds, maxPlayers', () => {
    const table = new Table('table-1', 10, 20, 9);
    expect(table.id).toBe('table-1');
    expect(table.smallBlind).toBe(10);
    expect(table.bigBlind).toBe(20);
    expect(table.maxPlayers).toBe(9);
  });

  test('defaults maxPlayers to 9', () => {
    const table = new Table('table-2', 5, 10);
    expect(table.maxPlayers).toBe(9);
  });

  test('empty table has no players', () => {
    const table = new Table('table-3', 10, 20);
    expect(Object.keys(table.players)).toHaveLength(0);
  });
});

describe('Table — addPlayer', () => {
  test('adds player with stack and assigns slot', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    expect(table.players.alice).toBeDefined();
    expect(table.players.alice.stack).toBe(1000);
    expect(table.players.alice.seat).toBe(0);
  });

  test('rejects when table is full', () => {
    const table = new Table('t2', 10, 20, 2);
    table.addPlayer('a', 1000);
    table.addPlayer('b', 1000);
    expect(() => table.addPlayer('c', 1000)).toThrow();
  });
});

describe('Table — removePlayer', () => {
  test('removes player from table', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    table.removePlayer('alice');
    expect(table.players.alice).toBeUndefined();
  });

  test('removing nonexistent player does nothing', () => {
    const table = new Table('t1', 10, 20);
    table.removePlayer('ghost');
    expect(Object.keys(table.players)).toHaveLength(0);
  });
});

describe('Table — startGame', () => {
  test('creates GameEngine and starts hand with seated players', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();
    expect(table.engine).toBeDefined();
    expect(table.state).toBe('playing');
  });

  test('does not start with fewer than 2 players', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    table.startGame();
    expect(table.engine).toBeNull();
    expect(table.state).toBe('waiting');
  });
});

describe('Table — handleAction', () => {
  test('delegates action to engine', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    // Player alice (seat 0 → engine player 1) folds
    table.handleAction('alice', 'fold');
    const enginePlayer1 = table.engine.players[1];
    expect(enginePlayer1.folded).toBe(true);
  });

  test('ignores action from player not in hand', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    // Should not throw even though 'charlie' isn't seated
    table.handleAction('charlie', 'fold');
  });
});

// tests/poker/table.test.js (appended — Task 10 hand history wiring)

describe('Table — hand history wiring (Task 10)', () => {
  test('startGame gives the engine tableId, playerIds, and dbQuery', () => {
    const dbQuery = vi.fn().mockResolvedValue({ rows: [{ id: 1 }] });
    const table = new Table('t-hh', 10, 20);
    table.dbQuery = dbQuery;
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    expect(table.engine).toBeDefined();
    expect(table.engine.tableId).toBe('t-hh');
    expect(table.engine.dbQuery).toBe(dbQuery);
    expect(table.engine.playerIds).toEqual(['alice', 'bob']);
  });

  test('endHand saves a hand_history row for each seated player', async () => {
    const dbQuery = vi.fn().mockResolvedValue({ rows: [{ id: 7 }] });
    const table = new Table('t-hh2', 10, 20);
    table.dbQuery = dbQuery;
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    // Play to showdown
    table.engine.playerAction(1, 'call', 20);
    table.engine.playerAction(2, 'call', 20);
    table.engine.nextRound();
    table.engine.nextRound();
    table.engine.nextRound();

    const history = await table.endHand();

    expect(history).toHaveLength(2); // one row per seated player
    expect(dbQuery).toHaveBeenCalledTimes(2);
    const [sql] = dbQuery.mock.calls[0];
    expect(sql).toContain('INSERT INTO hand_history');
    // Each row carries the table id
    expect(dbQuery.mock.calls[0][1][1]).toBe('t-hh2');
    expect(dbQuery.mock.calls[1][1][1]).toBe('t-hh2');
  });

  test('endHand with no dbQuery saves nothing and does not throw', async () => {
    const table = new Table('t-hh3', 10, 20);
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    const history = await table.endHand();
    expect(history).toEqual([]);
  });
});

describe('Table — getState', () => {
  test('returns table state for clients', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    const state = table.getState();
    expect(state.id).toBe('t1');
    expect(state.smallBlind).toBe(10);
    expect(state.bigBlind).toBe(20);
    expect(state.phase).toBe('playing');
    expect(state.players).toHaveLength(2);
    expect(state.pot).toBeGreaterThan(0);
    expect(state.communityCards).toBeDefined();
  });

  test('waiting table returns correct state', () => {
    const table = new Table('t1', 10, 20);
    table.addPlayer('alice', 1000);

    const state = table.getState();
    expect(state.phase).toBe('waiting');
    expect(state.players).toHaveLength(1);
  });
});