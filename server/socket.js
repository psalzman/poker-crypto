// server/socket.js
import { Table } from './poker/table.js';

// Active tables by tableId
const tables = new Map();

function getTable(tableId, smallBlind = 10, bigBlind = 20) {
  if (!tables.has(tableId)) {
    tables.set(tableId, new Table(tableId, smallBlind, bigBlind));
  }
  return tables.get(tableId);
}

export function setupSocket(io) {
  io.on('connection', (socket) => {
    let currentTableId = null;
    let currentPlayerId = null;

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
        }
      }
    });
  });
}