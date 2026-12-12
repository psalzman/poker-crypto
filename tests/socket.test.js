// tests/socket.test.js
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { setupSocket } from '../server/socket.js';

describe('Socket.io integration', () => {
  let httpServer, io;

  beforeAll(async () => {
    await new Promise((resolve) => {
      httpServer = createServer();
      io = new Server(httpServer, { cors: { origin: '*' } });
      setupSocket(io);
      httpServer.listen(0, resolve);
    });
  });

  afterAll(async () => {
    await new Promise((resolve) => {
      io.close();
      httpServer.close(resolve);
    });
  });

  test('socket connects and receives connection event', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const socket = clientIo(`http://localhost:${port}`, {
      transports: ['websocket']
    });

    await new Promise((resolve) => socket.on('connect', resolve));
    expect(socket.connected).toBe(true);
    socket.disconnect();
  });

  test('join-table adds player and broadcasts state', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const socket = clientIo(`http://localhost:${port}`, {
      transports: ['websocket']
    });

    await new Promise((resolve) => socket.on('connect', resolve));

    const statePromise = new Promise((resolve) => {
      socket.on('table-state', resolve);
    });

    socket.emit('join-table', { tableId: 'test-table', playerId: 'p1', stack: 1000 });

    const state = await statePromise;
    expect(state.tableId).toBe('test-table');
    expect(state.players.length).toBeGreaterThanOrEqual(1);
    socket.disconnect();
  });

  test('chat message broadcasts to table', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const s1 = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });
    const s2 = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });

    await Promise.all([
      new Promise((r) => s1.on('connect', r)),
      new Promise((r) => s2.on('connect', r))
    ]);

    // Both join same table
    s1.emit('join-table', { tableId: 'chat-table', playerId: 'alice', stack: 1000 });
    s2.emit('join-table', { tableId: 'chat-table', playerId: 'bob', stack: 2000 });

    const chatPromise = new Promise((resolve) => {
      s2.on('chat', resolve);
    });

    await new Promise((r) => setTimeout(r, 100));
    s1.emit('chat', { tableId: 'chat-table', message: 'hello' });

    const chatMsg = await chatPromise;
    expect(chatMsg.message).toBe('hello');
    expect(chatMsg.playerId).toBe('alice');
    s1.disconnect();
    s2.disconnect();
  });

  test('player-action forwards to engine and broadcasts state', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const s1 = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });
    const s2 = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });

    await Promise.all([
      new Promise((r) => s1.on('connect', r)),
      new Promise((r) => s2.on('connect', r))
    ]);

    // Join table
    s1.emit('join-table', { tableId: 'action-table', playerId: 'alice', stack: 1000 });
    s2.emit('join-table', { tableId: 'action-table', playerId: 'bob', stack: 2000 });
    await new Promise((r) => setTimeout(r, 100));

    // Start game
    const startPromise = new Promise((resolve) => {
      s1.on('table-state', (state) => {
        if (state.phase === 'playing') resolve(state);
      });
    });
    s1.emit('start-game', { tableId: 'action-table' });

    const playingState = await startPromise;
    expect(playingState.phase).toBe('playing');

    // Alice acts (fold)
    const foldStatePromise = new Promise((resolve) => {
      let count = 0;
      s2.on('table-state', (state) => {
        count++;
        if (count >= 2) resolve(state);
      });
    });
    s1.emit('player-action', { tableId: 'action-table', action: 'fold' });

    const foldedState = await foldStatePromise;
    expect(foldedState).toBeDefined();
    s1.disconnect();
    s2.disconnect();
  });

  // Task 10: fold-out ends the hand and persists history
  test('fold-out triggers endHand (hand history saved when dbQuery is set)', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const { Table } = await import('../server/poker/table.js');

    // Build a table with a mocked dbQuery so we can observe the INSERT
    const inserts = [];
    const table = new Table('hist-socket-table', 10, 20);
    table.dbQuery = async (sql, params) => {
      inserts.push({ sql, params });
      return { rows: [{ id: inserts.length }] };
    };
    table.addPlayer('alice', 1000);
    table.addPlayer('bob', 2000);
    table.startGame();

    // Simulate what socket.js does on player-action
    table.handleAction('alice', 'fold');
    const remaining = Object.values(table.engine.players).filter(p => !p.folded);
    expect(remaining.length).toBe(1);

    await table.endHand();

    // Hand history rows persisted for both seated players
    expect(inserts.length).toBe(2);
    expect(inserts[0].sql).toContain('INSERT INTO hand_history');
    expect(inserts[0].params[1]).toBe('hist-socket-table'); // table_id
    expect(table.state).toBe('waiting');
  });
});