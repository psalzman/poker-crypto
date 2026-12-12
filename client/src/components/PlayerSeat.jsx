// client/src/components/PlayerSeat.jsx
// Display player seat: player name, stack size, cards (if owner),
// action button, timer (60 seconds)

import { useState, useEffect } from 'react';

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

export default function PlayerSeat({
  playerId,
  playerName = 'Empty',
  stack = 0,
  cards = [],         // e.g. ['Ah', 'Kh']
  isActive = false,   // currently acting
  isFolded = false,
  isAllIn = false,
  isOwner = false,    // seat belongs to logged-in player (show cards)
  isBot = false,      // AI bot seat (show cards when revealed)
  timer = null,       // seconds remaining
  bet = 0,
}) {
  const seatClass = [
    'player-seat',
    isActive ? 'active' : '',
    isFolded ? 'folded' : '',
    isAllIn ? 'all-in' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={seatClass}>
      {timer !== null && isActive && (
        <div className="seat-timer">{timer}</div>
      )}
      <div className="seat-name">{playerName}</div>
      <div className="seat-stack">
        Stack: ${stack}
        {bet > 0 && <span style={{ marginLeft: '0.5rem', color: '#ffd93d' }}> (Bet: ${bet})</span>}
      </div>
      {(isOwner || isAllIn || isFolded || isBot) && cards.length > 0 && (
        <div className="seat-cards">
          {cards.map((card, i) => (
            <div key={i} className={`card ${cardColor(card)}`}>
              {cardDisplay(card)}
            </div>
          ))}
        </div>
      )}
      {!isOwner && !isBot && cards.length > 0 && !isAllIn && !isFolded && (
        <div className="seat-cards">
          {cards.map((_, i) => (
            <div key={i} className="card hidden">🂠</div>
          ))}
        </div>
      )}
      {isFolded && <div className="seat-status">Folded</div>}
      {isAllIn && <div className="seat-status">All In</div>}
      {isActive && !isFolded && !isAllIn && (
        <div className="seat-status" style={{ color: '#64ffda' }}>
          {isBot ? 'Thinking…' : 'Your Turn'}
        </div>
      )}
    </div>
  );
}