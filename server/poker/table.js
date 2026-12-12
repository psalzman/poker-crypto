// server/poker/table.js
import { GameEngine } from './game-engine.js';

export class Table {
  constructor(id, smallBlind, bigBlind, maxPlayers = 9, options = {}) {
    this.id = id;
    this.smallBlind = smallBlind;
    this.bigBlind = bigBlind;
    this.maxPlayers = maxPlayers;

    // Optional DB hook (Task 10): when set, hand history rows are persisted
    // at showdown via table.endHand(). Async (sql, params) => { rows }.
    this.dbQuery = null;

    // Bot players: playerId → BotPlayer instance
    this.bots = {};

    // playerId → { seat, stack, playerId, isBot }
    this.players = {};
    this.engine = null;
    this.state = 'waiting'; // 'waiting' | 'playing'
  }

  addPlayer(playerId, stack) {
    const seatCount = Object.keys(this.players).length;
    if (seatCount >= this.maxPlayers) {
      throw new Error(`Table ${this.id} is full (${this.maxPlayers} players)`);
    }
    this.players[playerId] = {
      playerId,
      seat: seatCount,
      stack,
      isBot: false
    };
  }

  addBot(botPlayer) {
    const seatCount = Object.keys(this.players).length;
    if (seatCount >= this.maxPlayers) {
      throw new Error(`Table ${this.id} is full (${this.maxPlayers} players)`);
    }
    this.bots[botPlayer.id] = botPlayer;
    this.players[botPlayer.id] = {
      playerId: botPlayer.id,
      seat: seatCount,
      stack: botPlayer.stack,
      isBot: true
    };
  }

  removePlayer(playerId) {
    delete this.players[playerId];
    delete this.bots[playerId];
  }

  startGame() {
    const playerIds = Object.keys(this.players);
    if (playerIds.length < 2) return;

    const numPlayers = playerIds.length;
    this.engine = new GameEngine(numPlayers, this.smallBlind, this.bigBlind, {
      dbQuery: this.dbQuery,
      tableId: this.id,
      playerIds // db player ids, seat-aligned: playerIds[i] ↔ engine seat i+1
    });

    // Assign stacks to engine players (1-indexed)
    playerIds.forEach((playerId, i) => {
      this.engine.players[i + 1].stack = this.players[playerId].stack;
    });

    // Store mapping so handleAction can find engine player
    this._seatMap = {};
    playerIds.forEach((playerId, i) => {
      this._seatMap[playerId] = i + 1;
    });

    this.engine.startHand();
    this.state = 'playing';
  }

  // Task 10: run showdown and persist the hand to hand_history.
  // Returns the inserted hand_history rows (empty when no dbQuery is set).
  async endHand(currency = 'USD', btcUsdPrice = 50000) {
    if (!this.engine) return [];
    this.engine.showdown(currency, btcUsdPrice);
    const rows = await this.engine.saveHandHistory();
    this.state = 'waiting';
    // Sync bot stacks from engine
    for (const [botId] of Object.entries(this.bots)) {
      const seat = this._seatMap?.[botId];
      if (seat) {
        this.bots[botId].stack = this.engine.players[seat].stack;
        this.players[botId].stack = this.engine.players[seat].stack;
      }
    }
    return rows;
  }

  handleAction(playerId, action, amount) {
    if (!this.engine || !this._seatMap) return;
    const enginePlayerId = this._seatMap[playerId];
    if (!enginePlayerId) return;
    this.engine.playerAction(enginePlayerId, action, amount);
  }

  // Return the bot's next action for the current engine state.
  // Returns null if the bot has no cards or already folded.
  getBotAction(playerId) {
    if (!this.engine || !this._seatMap) return null;
    const seat = this._seatMap[playerId];
    if (!seat) return null;
    const bot = this.bots[playerId];
    if (!bot) return null;

    const enginePlayer = this.engine.players[seat];
    if (!enginePlayer || enginePlayer.folded) return null;

    // Find current highest bet
    let highestBet = 0;
    for (const p of Object.values(this.engine.players)) {
      if (!p.folded && p.currentBet > highestBet) {
        highestBet = p.currentBet;
      }
    }

    return bot.decideAction({
      cards: enginePlayer.cards,
      communityCards: this.engine.communityCards,
      currentBet: highestBet,
      pot: this.engine.pot,
      myBet: enginePlayer.currentBet,
      playersRemaining: Object.values(this.engine.players).filter(p => !p.folded).length,
      bigBlind: this.bigBlind
    });
  }

  // Advance the hand to the next betting round.
  // Returns true if a new round was started, false if the hand is over.
  advanceRound() {
    if (!this.engine) return false;

    const activePlayers = Object.values(this.engine.players).filter(p => !p.folded);

    // If only one player remains unfolded, hand is over
    if (activePlayers.length <= 1) {
      return false;
    }

    // Advance the round
    this.engine.nextRound();

    // If we're past the river, hand is over (showdown)
    if (this.engine.currentRound === 'river') {
      // River betting still happens; after river betting the hand ends
      // But for simplicity, we'll let the caller decide when to call endHand
      return true;
    }

    return true;
  }

  getState() {
    const playerList = Object.values(this.players).map(p => ({
      playerId: p.playerId,
      seat: p.seat,
      stack: this.engine
        ? this.engine.players[this._seatMap[p.playerId]].stack
        : p.stack,
      cards: this.engine && this.state === 'playing'
        ? this.engine.players[this._seatMap[p.playerId]].cards
        : [],
      folded: this.engine && this.state === 'playing'
        ? this.engine.players[this._seatMap[p.playerId]].folded
        : false,
      isBot: p.isBot || false,
      currentBet: this.engine && this.state === 'playing'
        ? this.engine.players[this._seatMap[p.playerId]].currentBet
        : 0,
      allIn: this.engine && this.state === 'playing'
        ? this.engine.players[this._seatMap[p.playerId]].allIn
        : false
    }));

    return {
      id: this.id,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      maxPlayers: this.maxPlayers,
      phase: this.state,
      players: playerList,
      pot: this.engine ? this.engine.pot : 0,
      communityCards: this.engine ? this.engine.communityCards : [],
      currentRound: this.engine ? this.engine.currentRound : null,
      // Include which player should act next (engine doesn't track this yet,
      // so clients will use a simple round-robin or we add it later)
      currentTurn: this._getNextTurnPlayer()
    };
  }

  // Determine which player should act next (simple round-robin among unfolded players)
  _getNextTurnPlayer() {
    if (!this.engine || this.state !== 'playing') return null;

    const activePlayers = Object.values(this.engine.players)
      .filter(p => !p.folded)
      .sort((a, b) => a.id - b.id);

    if (activePlayers.length === 0) return null;

    // Find the first player with a bet to call (or just return the first active player)
    // This is simplified; real poker needs to track who acted last
    for (const p of activePlayers) {
      if (p.currentBet < this.bigBlind * activePlayers.length) {
        // This player still has a bet to make
        const seat = this._seatMap
          ? Object.keys(this._seatMap).find(key => this._seatMap[key] === p.id)
          : null;
        if (seat) return seat;
      }
    }

    // Fallback: return first active player
    const firstActive = activePlayers[0];
    const seat = this._seatMap
      ? Object.keys(this._seatMap).find(key => this._seatMap[key] === firstActive.id)
      : null;
    return seat;
  }
}