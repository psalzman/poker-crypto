// server/poker/table.js
import { GameEngine } from './game-engine.js';

export class Table {
  constructor(id, smallBlind, bigBlind, maxPlayers = 9) {
    this.id = id;
    this.smallBlind = smallBlind;
    this.bigBlind = bigBlind;
    this.maxPlayers = maxPlayers;

    // playerId → { seat, stack, playerId }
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
      stack
    };
  }

  removePlayer(playerId) {
    delete this.players[playerId];
  }

  startGame() {
    const playerIds = Object.keys(this.players);
    if (playerIds.length < 2) return;

    const numPlayers = playerIds.length;
    this.engine = new GameEngine(numPlayers, this.smallBlind, this.bigBlind);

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

  handleAction(playerId, action, amount) {
    if (!this.engine || !this._seatMap) return;
    const enginePlayerId = this._seatMap[playerId];
    if (!enginePlayerId) return;
    this.engine.playerAction(enginePlayerId, action, amount);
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
      currentRound: this.engine ? this.engine.currentRound : null
    };
  }
}