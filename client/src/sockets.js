// client/src/sockets.js
// Socket.io client for poker-crypto backend.
// Exports singleton socket instance + helper functions.

import { io } from 'socket.io-client';

const WS_URL = import.meta.env?.VITE_WS_URL || '';  // Empty = same origin (Vite proxies socket.io)

let socket = null;

/**
 * Get or create the Socket.io client instance.
 * @param {string} [token] - JWT token for auth (stored in connection auth payload).
 * @returns {import('socket.io-client').Socket}
 */
export function getSocket(token) {
  if (!socket) {
    socket = io(WS_URL, {
      auth: { token: token || localStorage.getItem('token') || '' },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
  }
  return socket;
}

/**
 * Join a poker table room.
 */
export function joinTable(tableId, playerId, stack = 1000) {
  const s = getSocket();
  s.emit('join-table', { tableId, playerId, stack });
}

/**
 * Leave a poker table room.
 */
export function leaveTable(tableId) {
  const s = getSocket();
  s.emit('leave-table', { tableId });
}

/**
 * Send a player action (fold, check, call, raise).
 */
export function sendAction(tableId, action, amount = null) {
  const s = getSocket();
  s.emit('player-action', { tableId, action, amount });
}

/**
 * Start the game at a table (host action).
 */
export function startGame(tableId) {
  const s = getSocket();
  s.emit('start-game', { tableId });
}

/**
 * Create a new table with configurable blinds.
 * Server responds with 'table-created' { tableId }.
 */
export function createTable(smallBlind, bigBlind) {
  const s = getSocket();
  s.emit('create-table', { smallBlind, bigBlind });
}

/**
 * Join a bot table: 1 human + N bots.
 * Server responds with 'joined-bot-table' { tableId, humanId }.
 */
export function joinBotTable(opts = {}) {
  const s = getSocket();
  s.emit('join-bot-table', {
    playerId: opts.playerId || null,
    numBots: opts.numBots || 1,
    smallBlind: opts.smallBlind || 10,
    bigBlind: opts.bigBlind || 20,
    stack: opts.stack || 1000
  });
}

/**
 * Start a bot game at a table (bots auto-play).
 */
export function startBotGame(tableId) {
  const s = getSocket();
  s.emit('start-bot-game', { tableId });
}

/**
 * Send a chat message.
 */
export function sendChat(tableId, message) {
  const s = getSocket();
  s.emit('chat', { tableId, message });
}

/**
 * Disconnect the socket (e.g., on logout).
 */
export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export default { getSocket, joinTable, leaveTable, sendAction, startGame, createTable, joinBotTable, startBotGame, sendChat, disconnectSocket };