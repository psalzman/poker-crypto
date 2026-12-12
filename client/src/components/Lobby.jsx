// client/src/components/Lobby.jsx
// Display real open tables (from GET /lobby + socket 'lobby-update').
// Each card shows blinds, players/max, status, and a Sit Down button.
// "Create Table" opens a form with configurable blinds.
// "Free Play" section: play vs 1/2/5 bots.

import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSocket, createTable, joinBotTable } from '../sockets.js';

const BLIND_PRESETS = [
  { label: 'Micro ($5/$10)', sb: 5, bb: 10 },
  { label: 'Low ($10/$20)', sb: 10, bb: 20 },
  { label: 'Medium ($25/$50)', sb: 25, bb: 50 },
  { label: 'High ($50/$100)', sb: 50, bb: 100 },
];

export default function Lobby() {
  const navigate = useNavigate();
  const [tables, setTables] = useState([]);
  const [connected, setConnected] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newBlinds, setNewBlinds] = useState({ smallBlind: 10, bigBlind: 20 });
  const [creating, setCreating] = useState(false);

  const refreshTables = useCallback(() => {
    fetch('/lobby')
      .then((r) => r.json())
      .then((data) => {
        if (data && Array.isArray(data.tables)) setTables(data.tables);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const socket = getSocket();

    socket.on('connect', () => {
      setConnected(true);
      refreshTables();
    });
    socket.on('disconnect', () => setConnected(false));

    // Server broadcasts real table list on changes
    socket.on('lobby-update', (data) => {
      if (data && data.tables) setTables(data.tables);
    });

    // New table created via socket → navigate into it
    socket.on('table-created', ({ tableId }) => {
      setCreating(false);
      setShowCreate(false);
      navigate(`/table/${tableId}`);
    });

    // Joined a bot table → navigate to it
    socket.on('joined-bot-table', ({ tableId }) => {
      navigate(`/table/${tableId}`);
    });

    if (socket.connected) {
      setConnected(true);
      refreshTables();
    }

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('lobby-update');
      socket.off('table-created');
      socket.off('joined-bot-table');
    };
  }, [navigate, refreshTables]);

  function handleSitDown(tableId) {
    navigate(`/table/${tableId}`);
  }

  function handleCreateTable() {
    createTable(newBlinds.smallBlind, newBlinds.bigBlind);
  }

  function handleBotGame(numBots) {
    joinBotTable({ numBots, smallBlind: 10, bigBlind: 20, stack: 1000 });
  }

  const statusLabel = (t) => {
    if (t.phase === 'playing') return 'Playing';
    return 'Waiting';
  };

  return (
    <div className="lobby">
      <h1>Poker Lobby</h1>
      <p style={{ marginBottom: '1rem', color: connected ? '#64ffda' : '#ff6b6b', fontSize: '0.85rem' }}>
        {connected ? '● Connected' : '○ Connecting...'}
      </p>

      {/* Free Play section */}
      <div className="free-play" style={{
        marginBottom: '1.5rem', padding: '1rem',
        background: '#16213e', border: '1px solid #0f3460', borderRadius: 8
      }}>
        <h3 style={{ color: '#64ffda', marginBottom: '0.75rem' }}>Free Play — vs Bots</h3>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className="sit-btn" onClick={() => handleBotGame(1)}>Play vs 1 Bot</button>
          <button className="sit-btn" onClick={() => handleBotGame(2)}>Play vs 2 Bots</button>
          <button className="sit-btn" onClick={() => handleBotGame(5)}>Play vs 5 Bots</button>
        </div>
      </div>

      {/* Create Table */}
      <div style={{ marginBottom: '1.5rem' }}>
        {showCreate ? (
          <div style={{
            padding: '1rem', background: '#16213e', border: '1px solid #0f3460',
            borderRadius: 8, display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap'
          }}>
            <label style={{ color: '#a8b2d1', fontSize: '0.9rem' }}>Blinds:</label>
            <select
              value={`${newBlinds.smallBlind}/${newBlinds.bigBlind}`}
              onChange={(e) => {
                const preset = BLIND_PRESETS.find((p) => `${p.sb}/${p.bb}` === e.target.value);
                if (preset) setNewBlinds({ smallBlind: preset.sb, bigBlind: preset.bb });
              }}
              style={{ padding: '0.4rem', background: '#0f3460', color: '#e6e6e6', borderRadius: 4 }}
            >
              {BLIND_PRESETS.map((p) => (
                <option key={p.label} value={`${p.sb}/${p.bb}`}>{p.label}</option>
              ))}
            </select>
            <button className="sit-btn" onClick={handleCreateTable}>Create</button>
            <button className="sit-btn" style={{ background: '#0f3460' }} onClick={() => setShowCreate(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="sit-btn" onClick={() => setShowCreate(true)}>+ Create Table</button>
        )}
      </div>

      {/* Table list — real tables only */}
      <div className="table-list">
        {tables.length === 0 && (
          <div className="table-card">
            <h3>No tables yet</h3>
            <div className="stakes" style={{ color: '#a8b2d1' }}>
              Create a table or play against bots to get started.
            </div>
          </div>
        )}
        {tables.map((table) => (
          <div key={table.id} className="table-card">
            <h3>{table.id}</h3>
            <div className="stakes">
              Blinds: ${table.smallBlind}/${table.bigBlind}
            </div>
            <div className="players-count">
              Players: {table.players}/{table.maxPlayers}
            </div>
            <div className="stakes">
              Status: {statusLabel(table)}
              {table.botTable && ' (bots)'}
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