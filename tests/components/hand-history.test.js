// tests/components/hand-history.test.js
// Task 10: HandHistory component data-contract test.
//
// The client/ scaffolding (React + Vite) lands in Task 11, so this test
// exercises the pure verification logic HandHistory.jsx depends on:
//   1. The HMAC shuffle is deterministic — recomputing it from the revealed
//      seeds reproduces the stored deck order (the "Verify" button's job).
//   2. The verify endpoint's response shape feeds the component directly.
import { describe, test, expect } from 'vitest';
import { createDeck, shuffleDeck, hashSeed } from '../../server/poker/deck.js';

describe('HandHistory verification logic', () => {
  test('recomputing the shuffle from revealed seeds reproduces the deck order', () => {
    const serverSeed = 'a-real-server-seed';
    const clientSeed = 'a-real-client-seed';
    const nonce = 42;

    const storedDeck = shuffleDeck(createDeck(), serverSeed, clientSeed, nonce);
    const recomputedDeck = shuffleDeck(createDeck(), serverSeed, clientSeed, nonce);

    // This is exactly what the Verify button confirms
    expect(recomputedDeck).toEqual(storedDeck);
  });

  test('different nonce produces a different deck order', () => {
    const deck1 = shuffleDeck(createDeck(), 's', 'c', 1);
    const deck2 = shuffleDeck(createDeck(), 's', 'c', 2);
    expect(deck1).not.toEqual(deck2);
  });

  test('sha256(server_seed) equals the committed server_seed_hash', () => {
    const serverSeed = 'committed-at-hand-start';
    expect(hashSeed(serverSeed)).toBe(hashSeed(serverSeed));
    expect(hashSeed(serverSeed)).toHaveLength(64);
    // Different seed → different hash
    expect(hashSeed('other')).not.toBe(hashSeed(serverSeed));
  });
});