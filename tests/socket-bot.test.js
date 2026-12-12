// tests/socket-bot.test.js
// Tests for bot tables, lobby endpoint, and lobby-update broadcasts.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { setupSocket, listTables } from '../server/socket.js';

describe('Bot tables & lobby', () => {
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

  test('listTables returns empty array when no tables exist', () => {
    expect(listTables()).toEqual([]);
  });

  test('create-table socket event creates a table and emits table-created', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const socket = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });
    await new Promise((resolve) => socket.on('connect', resolve));

    const createdPromise = new Promise((resolve) => {
      socket.on('table-created', resolve);
    });

    socket.emit('create-table', { smallBlind: 10, bigBlind: 20 });

    const result = await createdPromise;
    expect(result.tableId).toMatch(/^table-/);

    // Verify it shows in listTables
    const tables = listTables();
    const found = tables.find(t => t.id === result.tableId);
    expect(found).toBeDefined();
    expect(found.smallBlind).toBe(10);
    expect(found.bigBlind).toBe(20);

    socket.disconnect();
  });

  test('join-bot-table creates table with 1 human + N bots', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const socket = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });
    await new Promise((resolve) => socket.on('connect', resolve));

    const joinPromise = new Promise((resolve) => {
      socket.on('joined-bot-table', resolve);
    });

    socket.emit('join-bot-table', {
      playerId: 'human-1',
      numBots: 3,
      smallBlind: 10,
      bigBlind: 20,
      stack: 1000
    });

    const result = await joinPromise;
    expect(result.tableId).toMatch(/^bot-table-/);
    expect(result.humanId).toBe('human-1');

    // Verify table state has 4 players (1 human + 3 bots)
    const tables = listTables();
    const found = tables.find(t => t.id === result.tableId);
    expect(found).toBeDefined();
    expect(found.players).toBe(4);
    expect(found.botTable).toBe(true);

    socket.disconnect();
  });

  test('lobby-update is broadcast on table creation', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const socket = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });
    await new Promise((resolve) => socket.on('connect', resolve));

    const lobbyPromise = new Promise((resolve) => {
      socket.on('lobby-update', resolve);
    });

    socket.emit('create-table', { smallBlind: 25, bigBlind: 50 });

    const lobby = await lobbyPromise;
    expect(Array.isArray(lobby.tables)).toBe(true);

    socket.disconnect();
  });

  test('start-bot-game starts the game and bots auto-play', async () => {
    const { io: clientIo } = await import('socket.io-client');
    const port = httpServer.address().port;
    const socket = clientIo(`http://localhost:${port}`, { transports: ['websocket'] });
    await new Promise((resolve) => socket.on('connect', resolve));

    // Join a bot table
    const joinPromise = new Promise((resolve) => {
      socket.on('joined-bot-table', resolve);
    });

    socket.emit('join-bot-table', {
      playerId: 'human-bot-test',
      numBots: 2,
      smallBlind: 10,
      bigBlind: 20,
      stack: 1000
    });

    const { tableId } = await joinPromise;

    // Listen for table-state changes
    const stateChanges = [];
    socket.on('table-state', (state) => {
      stateChanges.push(state);
    });

    // Listen for bot actions
    const botActions = [];
    socket.on('bot-action', (action) => {
      botActions.push(action);
    });

    // Start the game
    socket.emit('start-bot-game', { tableId });

    // Wait for some bot activity (up to 5 seconds)
    await new Promise((resolve) => setTimeout(resolve, 5000));

    // Should have seen table-state with phase='playing'
    const playingStates = stateChanges.filter(s => s.phase === 'playing');
    expect(playingStates.length).toBeGreaterThan(0);

    // Should have seen at least one bot action
    expect(botActions.length).toBeGreaterThan(0);
    expect(botActions[0].action).toMatch(/fold|check|call|raise/);

    socket.disconnect();
  }, 10000);
});