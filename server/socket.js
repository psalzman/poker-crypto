// server/socket.js
// Socket.io wiring: join/leave tables, actions, bot (free-play) tables, lobby.

import { Table } from './poker/table.js';
import { createBots } from './poker/bot.js';

// Active tables by tableId
const tables = new Map();

function getTable(tableId, smallBlind = 10, bigBlind = 20) {
  if (!tables.has(tableId)) {
    tables.set(tableId, new Table(tableId, smallBlind, bigBlind));
  }
  return tables.get(tableId);
}

// Serialize the tables map for lobby display
export function listTables() {
  return Array.from(tables.values()).map((table) => ({
    id: table.id,
    smallBlind: table.smallBlind,
    bigBlind: table.bigBlind,
    maxPlayers: table.maxPlayers,
    players: Object.keys(table.players).length,
    phase: table.state,
    botTable: Object.keys(table.bots).length > 0
  }));
}

// Broadcast current lobby table list to everyone
export function broadcastLobby(io) {
  io.emit('lobby-update', { tables: listTables() });
}

let botTableCounter = 0;

export function setupSocket(io) {
  io.on('connection', (socket) => {
    let currentTableId = null;
    let currentPlayerId = null;

    // --- Lobby: create a table with configurable blinds ---
    socket.on('create-table', ({ smallBlind, bigBlind } = {}) => {
      const sb = Number(smallBlind) || 10;
      const bb = Number(bigBlind) || sb * 2;
      const tableId = `table-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const table = new Table(tableId, sb, bb);
      tables.set(tableId, table);
      broadcastLobby(io);
      socket.emit('table-created', { tableId });
    });

    // --- Free play: 1 human + N bots ---
    socket.on('join-bot-table', ({ playerId, numBots, smallBlind, bigBlind, stack } = {}) => {
      const sb = Number(smallBlind) || 10;
      const bb = Number(bigBlind) || sb * 2;
      const humanStack = Number(stack) || 1000;
      const bots = createBots(Math.min(Math.max(Number(numBots) || 1, 1), 8), humanStack);

      botTableCounter += 1;
      const tableId = `bot-table-${Date.now()}-${botTableCounter}`;
      const table = new Table(tableId, sb, bb);

      // Seat bots first so they sit in early positions
      bots.forEach((bot) => table.addBot(bot));
      const humanId = playerId || `player-${Date.now()}`;
      table.addPlayer(humanId, humanStack);

      tables.set(tableId, table);

      socket.join(tableId);
      currentTableId = tableId;
      currentPlayerId = humanId;

      io.to(tableId).emit('table-state', {
        tableId,
        ...table.getState()
      });
      broadcastLobby(io);
      socket.emit('joined-bot-table', { tableId, humanId });
    });

    // --- Start a bot game (bots auto-play) ---
    socket.on('start-bot-game', ({ tableId } = {}) => {
      const targetTableId = tableId || currentTableId;
      const table = tables.get(targetTableId);
      if (!table) return;

      table.startGame();
      io.to(targetTableId).emit('table-state', {
        tableId: targetTableId,
        ...table.getState()
      });

      // Auto-play bot turns after a short delay
      scheduleBotTurns(io, targetTableId);
    });

    socket.on('join-table', ({ tableId, playerId, stack }) => {
      const table = getTable(tableId);
      table.addPlayer(playerId, stack);

      socket.join(tableId);
      currentTableId = tableId;
      currentPlayerId = playerId;

      // Broadcast state to all in room
      io.to(tableId).emit('table-state', {
        tableId,
        ...table.getState()
      });
      broadcastLobby(io);
    });

    socket.on('leave-table', ({ tableId }) => {
      const table = tables.get(tableId);
      if (table && currentPlayerId) {
        table.removePlayer(currentPlayerId);
      }
      socket.leave(tableId);
      if (table) {
        io.to(tableId).emit('table-state', {
          tableId,
          ...table.getState()
        });
        broadcastLobby(io);
      }
      currentTableId = null;
      currentPlayerId = null;
    });

    socket.on('start-game', ({ tableId }) => {
      const table = tables.get(tableId);
      if (table) {
        table.startGame();
        io.to(tableId).emit('table-state', {
          tableId,
          ...table.getState()
        });
      }
    });

    socket.on('player-action', ({ tableId, action, amount }) => {
      const table = tables.get(tableId);
      if (table && currentPlayerId) {
        table.handleAction(currentPlayerId, action, amount);

        // Task 10: when only one player remains unfolded, the hand is over —
        // run showdown and persist hand history (fold-out win or showdown win).
        const remaining = table.engine
          ? Object.values(table.engine.players).filter(p => !p.folded)
          : [];
        if (table.state === 'playing' && remaining.length <= 1) {
          table.endHand().catch((err) => console.error('endHand failed:', err));
        }

        io.to(tableId).emit('table-state', {
          tableId,
          ...table.getState()
        });

        // Keep bots moving after a human action
        scheduleBotTurns(io, tableId);
      }
    });

    socket.on('chat', ({ tableId, message }) => {
      io.to(tableId).emit('chat', {
        tableId,
        playerId: currentPlayerId,
        message
      });
    });

    socket.on('disconnect', () => {
      if (currentTableId) {
        const table = tables.get(currentTableId);
        if (table) {
          table.removePlayer(currentPlayerId);
          io.to(currentTableId).emit('table-state', {
            tableId: currentTableId,
            ...table.getState()
          });
          broadcastLobby(io);
        }
      }
    });
  });
}

// --- Bot auto-play loop ---
// After every bot/human action we check whose turn it is; if it's a bot's
// turn, the bot acts after 1-2 seconds and the loop continues.
function scheduleBotTurns(io, tableId) {
  const table = tables.get(tableId);
  if (!table || table.state !== 'playing' || !table.engine) return;

  const currentTurnId = table.getState().currentTurn;
  if (!currentTurnId) return;

  const botIds = Object.keys(table.bots);
  if (botIds.length === 0) return;

  // If it's a human's turn, stop the bot loop
  if (!botIds.includes(currentTurnId)) return;

  // Avoid double-scheduling for the same table
  if (scheduleBotTurns._pending && scheduleBotTurns._pending.has(tableId)) return;
  scheduleBotTurns._pending = scheduleBotTurns._pending || new Set();
  scheduleBotTurns._pending.add(tableId);

  // 1-2 second "thinking" delay
  const delay = 1000 + Math.floor(Math.random() * 1000);
  setTimeout(() => {
    scheduleBotTurns._pending.delete(tableId);

    const t = tables.get(tableId);
    if (!t || t.state !== 'playing' || !t.engine) return;

    const turnId = t.getState().currentTurn;
    if (!turnId || !t.bots[turnId]) return; // human's turn or hand over

    const decision = t.getBotAction(turnId);
    if (!decision) {
      // Bot can't act (folded?) — try to advance
      const advanced = t.advanceRound();
      if (!advanced) {
        t.endHand().catch((err) => console.error('endHand failed:', err));
      }
      io.to(tableId).emit('table-state', {
        tableId,
        ...t.getState()
      });
      scheduleBotTurns(io, tableId);
      return;
    }

    t.handleAction(turnId, decision.action, decision.amount);

    io.to(tableId).emit('bot-action', {
      tableId,
      playerId: turnId,
      action: decision.action
    });

    io.to(tableId).emit('table-state', {
      tableId,
      ...t.getState()
    });

    // Hand over? Run showdown.
    const remaining = Object.values(t.engine.players).filter(p => !p.folded);
    if (t.state === 'playing' && remaining.length <= 1) {
      t.endHand().catch((err) => console.error('endHand failed:', err));
    } else if (t.state === 'playing') {
      // Keep bots moving
      scheduleBotTurns(io, tableId);
    }
  }, delay);
}

scheduleBotTurns._pending = new Set();