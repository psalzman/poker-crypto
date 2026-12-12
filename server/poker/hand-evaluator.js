// server/poker/hand-evaluator.js

// RANK_VALUES maps card rank character to numeric value for comparison
const RANK_VALUES = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
  'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14
};

// Parse card like 'Ah' → { rank: 'A', suit: 'h' }
function parseCard(card) {
  return {
    rank: card[0],
    suit: card.slice(1)
  };
}

// Get all 5-card combinations from N cards
function combinations(arr, k) {
  if (k === 0) return [[]];
  if (arr.length === 0) return [];
  
  const [first, ...rest] = arr;
  const withFirst = combinations(rest, k - 1).map(combo => [first, ...combo]);
  const withoutFirst = combinations(rest, k);
  
  return [...withFirst, ...withoutFirst];
}

// Evaluate a 5-card hand → { rank: string, value: number, cards: string[] }
function evaluateFiveCardHand(fiveCards) {
  const parsed = fiveCards.map(parseCard);
  const ranks = parsed.map(c => c.rank);
  const suits = parsed.map(c => c.suit);
  const rankValues = ranks.map(r => RANK_VALUES[r]).sort((a, b) => a - b);
  
  // Count rank occurrences
  const rankCounts = {};
  for (const r of ranks) {
    rankCounts[r] = (rankCounts[r] || 0) + 1;
  }
  const counts = Object.values(rankCounts).sort((a, b) => b - a);
  
  // Check flush (all same suit)
  const isFlush = suits.every(s => s === suits[0]);
  
  // Check straight (5 consecutive ranks)
  const uniqueRanks = [...new Set(rankValues)].sort((a, b) => a - b);
  let isStraight = false;
  let straightHigh = null;
  
  if (uniqueRanks.length === 5) {
    // Regular straight
    if (uniqueRanks[4] - uniqueRanks[0] === 4) {
      isStraight = true;
      straightHigh = uniqueRanks[4];
    }
    // Wheel: A-2-3-4-5 (A counts as 1)
    if (uniqueRanks[0] === 2 && uniqueRanks[1] === 3 && uniqueRanks[2] === 4 && uniqueRanks[3] === 5 && uniqueRanks[4] === 14) {
      isStraight = true;
      straightHigh = 5; // 5-high straight
    }
  }
  
  // Royal flush: 10-J-Q-K-A same suit
  const hasRoyalFlush = isFlush && isStraight && straightHigh === 14;
  
  // Determine hand rank and value
  if (hasRoyalFlush) {
    return { rank: 'royal flush', value: 9, cards: fiveCards };
  }
  
  if (isFlush && isStraight) {
    return { rank: 'straight flush', value: 8, cards: fiveCards };
  }
  
  if (counts[0] === 4) {
    return { rank: 'four of a kind', value: 7, cards: fiveCards };
  }
  
  if (counts[0] === 3 && counts[1] === 2) {
    return { rank: 'full house', value: 6, cards: fiveCards };
  }
  
  if (isFlush) {
    return { rank: 'flush', value: 5, cards: fiveCards };
  }
  
  if (isStraight) {
    return { rank: 'straight', value: 4, cards: fiveCards };
  }
  
  if (counts[0] === 3) {
    return { rank: 'three of a kind', value: 3, cards: fiveCards };
  }
  
  if (counts[0] === 2 && counts[1] === 2) {
    return { rank: 'two pair', value: 2, cards: fiveCards };
  }
  
  if (counts[0] === 2) {
    return { rank: 'one pair', value: 1, cards: fiveCards };
  }
  
  return { rank: 'high card', value: 0, cards: fiveCards };
}

export function evaluateHand(cards) {
  // Generate all 5-card combinations from 7 cards
  const combos = combinations(cards, 5);
  
  // Evaluate each combination and return the best
  let best = null;
  for (const combo of combos) {
    const evaluated = evaluateFiveCardHand(combo);
    if (!best || evaluated.value > best.value) {
      best = evaluated;
    }
  }
  
  return best;
}