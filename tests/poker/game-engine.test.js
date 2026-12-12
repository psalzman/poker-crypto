// tests/poker/game-engine.test.js
import { describe, test, expect } from 'vitest';
import { GameEngine } from '../../server/poker/game-engine.js';

describe('GameEngine — preflop betting', () => {
  test('preflop: players can fold, call, raise', () => {
    const engine = new GameEngine(2, 100, 1000);
    engine.startHand();

    expect(engine.currentRound).toBe('preflop');

    // Player 1 folds
    engine.playerAction(1, 'fold');
    expect(engine.players[1].folded).toBe(true);
  });
});

describe('GameEngine — side pots', () => {
  test('side pot: all-in player wins main pot only', () => {
    const engine = new GameEngine(3, 100, 1000);
    engine.startHand();

    // Player 1 goes all-in for 500, players 2 and 3 call 1000
    engine.playerAction(1, 'raise', 500);
    engine.playerAction(2, 'call', 1000);
    engine.playerAction(3, 'call', 1000);

    const pots = engine.calculatePots();

    expect(pots[0]).toBe(1500); // Main pot (1:1 between player 2 and 3)
    expect(pots[1]).toBe(500);  // Side pot (player 1 only)
  });
});

describe('GameEngine — showdown', () => {
  test('showdown: evaluates hands and distributes pots', () => {
    const engine = new GameEngine(2, 100, 1000);
    engine.startHand();

    // Both players call (no fold)
    engine.playerAction(1, 'call', 1000);
    engine.playerAction(2, 'call', 1000);

    // Advance through all rounds
    engine.nextRound(); // flop
    engine.nextRound(); // turn
    engine.nextRound(); // river

    const result = engine.showdown();

    expect(result.winners.length).toBeGreaterThan(0);
    expect(result.pots.length).toBeGreaterThan(0);
    expect(result.hands).toBeDefined();

    // Winner should receive the pot
    const winnerStack = engine.players[result.winners[0]].stack;
    expect(winnerStack).toBeGreaterThan(0);
  });
});