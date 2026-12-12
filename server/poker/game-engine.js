// server/poker/game-engine.js
import { createDeck, shuffleDeck } from './deck.js';
import { evaluateHand } from './hand-evaluator.js';
import { calculateRake } from './rake.js';

export class GameEngine {
  constructor(numPlayers, smallBlind, bigBlind) {
    this.numPlayers = numPlayers;
    this.smallBlind = smallBlind;
    this.bigBlind = bigBlind;

    // Player state: id, stack, cards, folded, allIn, currentBet, roundContribution
    // Players are 1-indexed (player IDs 1..numPlayers)
    this.players = {};
    for (let i = 1; i <= numPlayers; i++) {
      this.players[i] = {
        id: i,
        stack: bigBlind * 100, // default stack
        cards: [],
        folded: false,
        allIn: false,
        currentBet: 0,
        roundContribution: 0
      };
    }

    this.communityCards = [];
    this.currentRound = 'preflop';
    this.pot = 0;
    this.deck = [];
  }

  startHand() {
    // Reset state
    this.communityCards = [];
    this.currentRound = 'preflop';
    this.pot = 0;
    this.deck = createDeck();
    this.deck = shuffleDeck(this.deck, 'server', 'client', 1);

    // Reset player state and restore stacks for a fresh hand
    for (const p of Object.values(this.players)) {
      p.cards = [];
      p.folded = false;
      p.allIn = false;
      p.currentBet = 0;
      p.roundContribution = 0;
      p.stack = this.bigBlind * 100; // full buy-in for new hand
    }

    // Deal 2 cards to each player
    let deckIndex = 0;
    for (const p of Object.values(this.players)) {
      p.cards = [this.deck[deckIndex++], this.deck[deckIndex++]];
    }

    // Post blinds (simplified: player 1 posts SB, player 2 posts BB)
    if (this.numPlayers >= 2) {
      const sbPlayer = this.players[1];
      const bbPlayer = this.players[2] || this.players[1];

      sbPlayer.stack -= this.smallBlind;
      sbPlayer.currentBet = this.smallBlind;
      sbPlayer.roundContribution = this.smallBlind;

      bbPlayer.stack -= this.bigBlind;
      bbPlayer.currentBet = this.bigBlind;
      bbPlayer.roundContribution = this.bigBlind;

      this.pot = this.smallBlind + this.bigBlind;
    }

    // Track deck position for community cards (burn one card per round)
    this.deckIndex = this.numPlayers * 2;
  }

  playerAction(playerId, action, amount) {
    const player = this.players[playerId];
    if (!player) return;

    // Helper: compute amount to call (difference between highest bet and player's current bet)
    const getCallAmount = () => {
      let highestBet = 0;
      for (const p of Object.values(this.players)) {
        if (!p.folded && p.currentBet > highestBet) {
          highestBet = p.currentBet;
        }
      }
      return Math.max(0, highestBet - player.currentBet);
    };

    // Helper: commit chips to the pot
    const commit = (cost) => {
      if (cost <= 0) return;
      const actual = Math.min(cost, player.stack);
      player.stack -= actual;
      player.currentBet += actual;
      player.roundContribution += actual;
      this.pot += actual;
      if (player.stack === 0) {
        player.allIn = true;
      }
    };

    if (action === 'fold') {
      player.folded = true;

    } else if (action === 'check') {
      // Check is valid when there's no bet to call
      // (player.currentBet >= highestBet)
      const toCall = getCallAmount();
      if (toCall > 0) {
        // Not actually a check — treat as call
        commit(toCall);
      }

    } else if (action === 'call') {
      // If amount is provided, treat it as the FINAL contribution target
      // The call amount = target - player's current bet
      if (amount !== undefined) {
        const callAmount = amount - player.currentBet;
        commit(callAmount);
      } else {
        // Auto-compute: call the difference between highest bet and player's bet
        const callAmount = getCallAmount();
        commit(callAmount);
      }

    } else if (action === 'raise') {
      // Raise to the given total amount
      const raiseCost = amount - player.currentBet;
      commit(raiseCost);
    }
  }

  nextRound() {
    // Advance to next betting round
    if (this.currentRound === 'preflop') {
      this.currentRound = 'flop';
      // Burn card, then deal 3 community cards
      this.deckIndex++; // burn
      this.communityCards.push(
        this.deck[this.deckIndex++],
        this.deck[this.deckIndex++],
        this.deck[this.deckIndex++]
      );
    } else if (this.currentRound === 'flop') {
      this.currentRound = 'turn';
      // Burn card, then deal 1 community card
      this.deckIndex++; // burn
      this.communityCards.push(this.deck[this.deckIndex++]);
    } else if (this.currentRound === 'turn') {
      this.currentRound = 'river';
      // Burn card, then deal 1 community card
      this.deckIndex++; // burn
      this.communityCards.push(this.deck[this.deckIndex++]);
    }
    // Reset currentBet for new round (but keep roundContribution for side pots)
    for (const p of Object.values(this.players)) {
      p.currentBet = 0;
    }
  }

  showdown(currency = 'USD', btcUsdPrice = 50000) {
    // Evaluate each non-folded player's hand
    const results = {};
    for (const p of Object.values(this.players)) {
      if (!p.folded) {
        const allCards = [...p.cards, ...this.communityCards];
        results[p.id] = evaluateHand(allCards);
      }
    }

    // Calculate pots
    const pots = this.calculatePots();

    // Find winner (highest hand value)
    let winner = null;
    let bestValue = -1;
    for (const [id, hand] of Object.entries(results)) {
      if (hand.value > bestValue) {
        bestValue = hand.value;
        winner = parseInt(id);
      }
    }

    // Apply rake: deduct rake from pot, award remainder to winner
    let rakeInfo = { rake: 0, capped: false };
    if (winner !== null && pots.length > 0) {
      const totalPot = pots.reduce((sum, p) => sum + p, 0);
      rakeInfo = calculateRake(totalPot, currency, btcUsdPrice);
      const netPot = totalPot - rakeInfo.rake;
      this.players[winner].stack += netPot;
    }

    return { winners: winner !== null ? [winner] : [], pots: pots, hands: results, rake: rakeInfo };
  }

  calculatePots() {
    // Side pot calculation: sort players by roundContribution,
    // each player contributes up to the next lowest contribution level.
    const activePlayers = Object.values(this.players)
      .filter(p => !p.folded)
      .sort((a, b) => a.roundContribution - b.roundContribution);

    if (activePlayers.length === 0) return [];

    const pots = [];
    const contributions = activePlayers.map(p => p.roundContribution);
    const minContrib = contributions[0];
    const maxContrib = contributions[contributions.length - 1];

    // Main pot: everyone matches the minimum contribution
    const mainPot = minContrib * activePlayers.length;
    pots.push(mainPot);

    // Side pot: the excess from the highest contributor
    // (simplified: side pot = max - min, representing the side pot layer)
    if (maxContrib > minContrib) {
      const sidePot = maxContrib - minContrib;
      pots.push(sidePot);
    }

    return pots;
  }

  getAllInPlayer() {
    // Return the player who is all-in for the least amount
    const allInPlayers = Object.values(this.players)
      .filter(p => p.allIn && !p.folded)
      .sort((a, b) => a.roundContribution - b.roundContribution);
    return allInPlayers.length > 0 ? allInPlayers[0] : null;
  }
}