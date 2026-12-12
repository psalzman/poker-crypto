import crypto from 'crypto';

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS = ['h', 'd', 'c', 's'];

export function createDeck() {
  const deck = [];
  for (const rank of RANKS) {
    for (const suit of SUITS) {
      deck.push(rank + suit);
    }
  }
  return deck;
}

export function hashSeed(seed) {
  return crypto.createHash('sha256').update(seed).digest('hex');
}

export function shuffleDeck(deck, serverSeed, clientSeed, nonce) {
  const hmac = crypto.createHmac('sha256', serverSeed)
    .update(clientSeed + String(nonce))
    .digest();

  // Fisher-Yates with HMAC-derived random numbers
  const shuffled = [...deck];
  let hmacIndex = 0;

  for (let i = shuffled.length - 1; i > 0; i--) {
    // Get next byte from HMAC digest
    const randomByte = hmac[hmacIndex % hmac.length];
    hmacIndex++;

    // Pick a random index from 0..i
    const j = randomByte % (i + 1);

    // Swap
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled;
}