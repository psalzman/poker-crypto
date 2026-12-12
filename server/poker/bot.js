// server/poker/bot.js
// Simple AI bot players for free-play games.
// Bot logic: preflop raises with premium hands, calls with medium, folds weak.
// Postflop: check/fold weak, bet/raise strong, call medium. Slight randomness.

const BOT_NAMES = [
  'Bot Alice', 'Bot Bob', 'Bot Charlie', 'Bot Diana', 'Bot Eve',
  'Bot Frank', 'Bot Grace', 'Bot Henry', 'Bot Ivy', 'Bot Jack'
];

// Preflop hand strength tiers (2-card combos from standard deck)
const RANKS = ['2','3','4','5','6','7','8','9','T','J','Q','K','A'];
const RANK_VAL = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));

function handStrength(cards) {
  // Returns 0-100 strength score
  if (!cards || cards.length < 2) return 50;
  const [c1, c2] = cards;
  const r1 = c1.slice(0, -1), s1 = c1.slice(-1);
  const r2 = c2.slice(0, -1), s2 = c2.slice(-1);
  const v1 = RANK_VAL[r1] || 2, v2 = RANK_VAL[r2] || 2;
  const suited = s1 === s2;

  if (v1 === v2) {
    // Pair: AA=100, KK=95, QQ=85, JJ=75, TT=68, 99=60, 88-22=45-55
    if (v1 >= 14) return 100; // AA
    if (v1 === 13) return 95; // KK
    if (v1 === 12) return 85; // QQ
    if (v1 === 11) return 75; // JJ
    if (v1 === 10) return 68; // TT
    if (v1 === 9)  return 60; // 99
    return 45 + (v1 - 2);     // 22-88
  }
  // Unpaired: high cards
  const high = Math.max(v1, v2), low = Math.min(v1, v2);
  if (high === 14 && low === 13) return 92; // AKs
  if (high === 14 && low === 12) return 88; // AQs
  if (high === 14 && low === 11) return 72; // AJs
  if (high === 13 && low === 12) return 80; // KQs
  if (high === 13) return 55 + low;        // Kx
  if (high === 12) return 50 + low;        // Qx
  if (high === 14) return 48 + low;        // Ax
  if (high === 11) return 42 + low;        // Jx
  return 30 + low;
}

export class BotPlayer {
  constructor(name, stack = 1000) {
    this.id = `bot-${name.replace(/\s/g, '-').toLowerCase()}`;
    this.name = name;
    this.stack = stack;
    this.isBot = true;
  }

  // Decide action given current game context
  // engineState: { cards, communityCards, currentBet, pot, myBet, playersRemaining }
  decideAction(engineState) {
    const { cards, communityCards, currentBet, pot, myBet, playersRemaining } = engineState;
    const strength = handStrength(cards);
    const toCall = currentBet - (myBet || 0);
    const bigBlind = engineState.bigBlind || 20;

    // Slight randomness: 10% chance to act one tier differently
    const jitter = Math.random() < 0.10 ? (Math.random() < 0.5 ? -8 : 8) : 0;
    const adjStrength = Math.max(0, Math.min(100, strength + jitter));

    if (communityCards.length === 0) {
      // Preflop logic
      if (adjStrength >= 80) {
        // Premium: raise (AA, KK, QQ, AK, AQ)
        return { action: 'raise', amount: Math.max(toCall, 0) + bigBlind * 2 };
      } else if (adjStrength >= 60) {
        // Medium: call (JJ-99, AQ-KQ suited variants)
        return toCall > 0 ? { action: 'call', amount: toCall } : { action: 'check' };
      } else if (adjStrength >= 40 && toCall === 0) {
        // Weak but free: check
        return { action: 'check' };
      } else {
        // Weak: fold or check if free
        return toCall > 0 ? { action: 'fold' } : { action: 'check' };
      }
    } else {
      // Postflop logic
      if (adjStrength >= 75) {
        // Strong: bet/raise
        const betSize = Math.max(Math.round(pot * 0.6), bigBlind * 2);
        return { action: 'raise', amount: toCall + betSize };
      } else if (adjStrength >= 50) {
        // Medium: call or check
        return toCall > 0 ? { action: 'call', amount: toCall } : { action: 'check' };
      } else if (adjStrength >= 35) {
        // Slightly weak: check/fold
        return toCall > 0 ? { action: 'fold' } : { action: 'check' };
      } else {
        // Very weak: fold
        return toCall > 0 ? { action: 'fold' } : { action: 'check' };
      }
    }
  }
}

// Factory: create N bots for a table
export function createBots(count, stack = 1000) {
  const bots = [];
  for (let i = 0; i < Math.min(count, BOT_NAMES.length); i++) {
    bots.push(new BotPlayer(BOT_NAMES[i], stack));
  }
  return bots;
}

export { BOT_NAMES, handStrength };