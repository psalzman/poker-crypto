// client/src/components/PokerTable.jsx
// Main poker table UI: community cards, pot, player seats, betting controls.
// Connects to Socket.io, listens for game events (table-state, cards dealt, showdown).

import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSocket, joinTable, leaveTable, sendAction, startGame } from '../sockets.js';
import PlayerSeat from './PlayerSeat.jsx';
import BettingControls from './BettingControls.jsx';

function cardColor(card) {
  if (!card) return '';
  const suit = card.slice(-1);
  return (suit === 'h' || suit === 'd') ? 'red' : '';
}

function cardDisplay(card) {
  if (!card) return '?';
  const rank = card.slice(0, -1);
  const suitMap = { h: '♥', d: '♦', c: '♣', s: '♠' };
  const suit = suitMap[card.slice(-1)] || '?';
  return `${rank}${suit}`;
}

export default function PokerTable({ player }) {
  const { id: tableId } = useParams();
  const navigate = useNavigate();

  const [tableState, setTableState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [timer, setTimer] = useState(60);
  const [joined, setJoined] = useState(false);
  const [botThinking, setBotThinking] = useState(null); // playerId of bot on turn
  const [joinedBotTable, setJoinedBotTable] = useState(false);

  // Timer countdown
  useEffect(() => {
    if (!tableState || tableState.state !== 'playing') return;
    setTimer(60);
    const interval = setInterval(() => {
      setTimer((t) => (t > 0 ? t - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [tableState?.state, tableState?.currentTurn]);

  // Socket connection + join table
  useEffect(() => {
    const socket = getSocket();

    // A bot-table URL: server seats us as the human automatically
    const isBotTable = tableId && tableId.startsWith('bot-table-');

    function doJoin() {
      if (isBotTable) {
        if (!joinedBotTable) {
          socket.emit('join-bot-table', {
            playerId: player?.id,
            numBots: 1,
            smallBlind: 10,
            bigBlind: 20,
            stack: 1000
          });
        }
      } else if (player && !joined) {
        joinTable(tableId, player.id, 1000);
        setJoined(true);
      }
    }

    socket.on('connect', () => {
      setConnected(true);
      doJoin();
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('table-state', (state) => {
      setTableState(state);
    });

    // Track which bot is acting so we can show "Bot is thinking..."
    socket.on('bot-action', ({ playerId }) => {
      setBotThinking(playerId);
      setTimeout(() => setBotThinking(null), 1500);
    });

    socket.on('joined-bot-table', ({ tableId: newTableId }) => {
      setJoinedBotTable(true);
      if (newTableId !== tableId) {
        // Navigate to the actual bot table id
        navigate(`/table/${newTableId}`, { replace: true });
      }
    });

    if (socket.connected) {
      setConnected(true);
      doJoin();
    }

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('table-state');
      socket.off('bot-action');
      socket.off('joined-bot-table');
      if (joined) {
        leaveTable(tableId);
      }
    };
  }, [tableId, player?.id, joined, joinedBotTable]);

  const handleAction = useCallback((action, amount) => {
    sendAction(tableId, action, amount);
  }, [tableId]);

  const handleStartGame = useCallback(() => {
    startGame(tableId);
  }, [tableId]);

  const handleLeave = useCallback(() => {
    leaveTable(tableId);
    navigate('/');
  }, [tableId, navigate]);

  if (!tableState) {
    return (
      <div className="poker-table">
        <div className="table-header">
          <span>Table {tableId}</span>
          <span style={{ color: connected ? '#64ffda' : '#ff6b6b' }}>
            {connected ? '● Connected — joining...' : '○ Connecting...'}
          </span>
        </div>
      </div>
    );
  }

  // Derive state from table-state
  const players = tableState.players || [];
  const communityCards = tableState.communityCards || [];
  const pot = tableState.pot || 0;
  const gameState = tableState.state || 'waiting';
  const currentTurn = tableState.currentTurn || null;
  const currentPlayer = tableState.currentPlayer || null;

  // Determine if current player can act
  const myPlayer = players.find((p) => p.playerId === player?.id);
  const isMyTurn = currentTurn === player?.id || currentPlayer === player?.id;

  // Derive betting options
  const canCheck = myPlayer?.bet === 0 || myPlayer?.lastAction === 'check';
  const callAmount = myPlayer ? Math.max(0, (myPlayer.currentBet || 0) - (myPlayer.bet || 0)) : 0;
  const minRaise = callAmount > 0 ? callAmount : (tableState.bigBlind || 20);
  const maxRaise = myPlayer ? myPlayer.stack : 0;

  return (
    <div className="poker-table">
      <div className="table-header">
        <span>Table {tableId} — ${tableState.smallBlind || 10}/${tableState.bigBlind || 20}</span>
        <span className="pot-display">Pot: ${pot}</span>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {gameState === 'waiting' && (
            <button className="sit-btn" onClick={handleStartGame}>
              Start Game
            </button>
          )}
          <button className="sit-btn" style={{ background: '#0f3460' }} onClick={handleLeave}>
            Leave
          </button>
        </div>
      </div>

      {/* Community Cards */}
      <div className="community-cards">
        {(communityCards.length > 0 ? communityCards : [null, null, null, null, null]).map((card, i) => (
          <div key={i} className={`card ${card ? cardColor(card) : 'hidden'}`}>
            {card ? cardDisplay(card) : '🂠'}
          </div>
        ))}
      </div>

      {/* Player Seats */}
      <div className="seats-grid">
        {players.map((seat, idx) => (
          <PlayerSeat
            key={seat.playerId || idx}
            playerId={seat.playerId}
            playerName={
              seat.isBot
                ? seat.playerId.replace('bot-', 'Bot ').replace(/-/g, ' ')
                : seat.playerId === player?.id
                  ? player.username
                  : `Player ${seat.playerId}`
            }
            stack={seat.stack || 0}
            cards={seat.cards || []}
            isActive={seat.playerId === currentTurn || seat.playerId === currentPlayer}
            isFolded={seat.folded || false}
            isAllIn={seat.allIn || false}
            isOwner={seat.playerId === player?.id}
            isBot={seat.isBot || false}
            timer={timer}
            bet={seat.bet || 0}
          />
        ))}
        {/* Empty seats */}
        {Array.from({ length: Math.max(0, 6 - players.length) }).map((_, idx) => (
          <PlayerSeat
            key={`empty-${idx}`}
            playerName="Empty Seat"
            stack={0}
            isOwner={false}
          />
        ))}
      </div>

      {/* Bot thinking indicator */}
      {botThinking && (
        <div style={{ textAlign: 'center', marginTop: '0.75rem', color: '#ffd93d', fontSize: '1rem' }}>
          {botThinking.replace('bot-', 'Bot ').replace(/-/g, ' ')} is thinking…
        </div>
      )}

      {/* Betting Controls */}
      {gameState === 'playing' && (
        <BettingControls
          tableId={tableId}
          onAction={handleAction}
          canCheck={canCheck}
          callAmount={callAmount}
          minRaise={minRaise}
          maxRaise={maxRaise}
          currentBet={myPlayer?.currentBet || 0}
          isMyTurn={isMyTurn}
          disabled={!isMyTurn}
        />
      )}

      {/* Game state indicator */}
      {gameState !== 'playing' && gameState !== 'waiting' && (
        <div style={{ textAlign: 'center', marginTop: '1rem', color: '#64ffda', fontSize: '1.1rem' }}>
          {gameState === 'showdown' ? '🎉 Showdown!' : gameState === 'finished' ? 'Hand Complete' : gameState}
        </div>
      )}
    </div>
  );
}