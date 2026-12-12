// Manual test script (Task 10 Step 6): play a hand, save history, verify.
// Run: node /tmp/manual-hand-history.mjs
import { createDeck, shuffleDeck, hashSeed } from '../server/poker/deck.js';
import { GameEngine } from '../server/poker/game-engine.js';

const inserts = [];
const dbQuery = async (sql, params) => {
  inserts.push({ sql, params });
  return { rows: [{ id: inserts.length }] };
};

// 1. Play a hand with a fixed seed
const engine = new GameEngine(2, 10, 20, { dbQuery, tableId: 'manual-table', playerIds: ['alice', 'bob'] });
engine.startHand({ serverSeed: 'manual-server-seed', clientSeed: 'manual-client-seed', nonce: 99 });
console.log('server_seed:', engine.serverSeed);
console.log('client_seed:', engine.clientSeed);
console.log('nonce:', engine.nonce);
console.log('hand_number:', engine.handNumber);

engine.playerAction(1, 'call', 20);
engine.playerAction(2, 'call', 20);
engine.nextRound(); // flop
engine.nextRound(); // turn
engine.nextRound(); // river

const result = engine.showdown('USD', 50000);
console.log('winners:', result.winners, 'pots:', result.pots, 'rake:', result.rake);

// 2. Save history
const rows = await engine.saveHandHistory();
console.log('saved rows:', rows.length, 'ids:', rows.map(r => r.id));

// 3. Verify the saved row can be recomputed
const saved = inserts[0].params;
const storedDeck = JSON.parse(saved[7]);
const recomputed = shuffleDeck(createDeck(), saved[4], saved[5], saved[6]);
console.log('stored deck === recomputed deck:', JSON.stringify(storedDeck) === JSON.stringify(recomputed));
console.log('sha256(server_seed) === server_seed_hash:', hashSeed(saved[4]) === saved[3]);
console.log('community cards stored:', saved[8]);
console.log('pots stored:', saved[9], 'winners stored:', saved[10]);