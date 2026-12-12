// client/src/components/BettingControls.jsx
// Display betting controls: fold, check, call, raise buttons.
// Raise slider (min raise to all-in). Submit action → emit Socket.io event.

import { useState, useEffect } from 'react';

export default function BettingControls({
  tableId,
  onAction,        // (action, amount) => void
  canCheck = false,
  callAmount = 0,
  minRaise = 0,
  maxRaise = 0,    // all-in amount
  currentBet = 0,
  isMyTurn = false,
  disabled = false,
}) {
  const [raiseAmount, setRaiseAmount] = useState(minRaise || currentBet);

  useEffect(() => {
    setRaiseAmount(minRaise || currentBet || 0);
  }, [minRaise, currentBet]);

  function handleFold() {
    onAction('fold', null);
  }

  function handleCheck() {
    onAction('check', null);
  }

  function handleCall() {
    onAction('call', callAmount);
  }

  function handleRaise() {
    onAction('raise', raiseAmount);
  }

  function handleAllIn() {
    onAction('raise', maxRaise);
  }

  if (!isMyTurn || disabled) {
    return (
      <div className="betting-controls">
        <span style={{ color: '#a8b2d1' }}>
          {disabled ? 'Waiting...' : 'Opponent\'s turn...'}
        </span>
      </div>
    );
  }

  return (
    <div className="betting-controls">
      <button className="btn-fold" onClick={handleFold}>
        Fold
      </button>

      {canCheck ? (
        <button className="btn-check" onClick={handleCheck}>
          Check
        </button>
      ) : (
        <button className="btn-call" onClick={handleCall}>
          Call ${callAmount}
        </button>
      )}

      {maxRaise > 0 && (
        <>
          <div className="raise-slider">
            <input
              type="range"
              min={minRaise}
              max={maxRaise}
              step={1}
              value={raiseAmount}
              onChange={(e) => setRaiseAmount(Number(e.target.value))}
            />
          </div>
          <button className="btn-raise" onClick={handleRaise}>
            Raise ${raiseAmount}
          </button>
          <button className="btn-allin" onClick={handleAllIn}>
            All In ${maxRaise}
          </button>
        </>
      )}
    </div>
  );
}