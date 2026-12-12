// client/src/components/Lobby.jsx
// Display list of open tables with stakes, players, avg pot.
// "Sit Down" button navigates to /table/:id

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSocket } from '../sockets.js';

// Demo tables for MVP (no lobby endpoint yet — will come from socket or REST later)
const DEMO_TABLES = [
  { id: 'table-1', name: 'Table 1 — Micro', smallBlind: 5, bigBlind: 10, maxPlayers: 6, players: 3, avgPot: 150 },
  { id: 'table-2', name: 'Table 2 — Low', smallBlind: 10, bigBlind: 20, maxPlayers: 9, players: 5, avgPot: 320 },
  { id: 'table-3', name: 'Table 3 — Medium', smallBlind: 25, bigBlind: 50, maxPlayers: 6, players: 2, avgPot: 800 },
  { id: 'table-4', name: 'Table 4 — High', smallBlind: 50, bigBlind: 100, maxPlayers: 9, players: 7, avgPot: 2400 },
];

export default function Lobby() {
  const navigate = useNavigate();
  const [tables, setTables] = useState(DEMO_TABLES);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = getSocket();

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    // Listen for lobby table updates (future: server emits 'lobby-update')
    socket.on('lobby-update', (data) => {
      if (data && data.tables) setTables(data.tables);
    });

    if (socket.connected) setConnected(true);

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('lobby-update');
    };
  }, []);

  function handleSitDown(tableId) {
    navigate(`/table/${tableId}`);
  }

  return (
    <div className="lobby">
      <h1>Poker Lobby</h1>
      <p style={{ marginBottom: '1rem', color: connected ? '#64ffda' : '#ff6b6b', fontSize: '0.85rem' }}>
        {connected ? '● Connected' : '○ Connecting...'}
      </p>
      <div className="table-list">
        {tables.map((table) => (
          <div key={table.id} className="table-card">
            <h3>{table.name}</h3>
            <div className="stakes">
              Stakes: ${table.smallBlind}/${table.bigBlind}
            </div>
            <div className="players-count">
              Players: {table.players}/{table.maxPlayers}
            </div>
            <div className="stakes">
              Avg Pot: ${table.avgPot}
            </div>
            <button
              className="sit-btn"
              onClick={() => handleSitDown(table.id)}
              disabled={table.players >= table.maxPlayers}
            >
              {table.players >= table.maxPlayers ? 'Full' : 'Sit Down'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}