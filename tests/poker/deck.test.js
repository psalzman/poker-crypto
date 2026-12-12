// tests/poker/deck.test.js
import { describe, test, expect } from 'vitest';
import { createDeck, shuffleDeck, hashSeed } from '../../server/poker/deck.js';

describe('createDeck', () => {
  test('returns 52 cards', () => {
    const deck = createDeck();
    expect(deck.length).toBe(52);
    expect(deck).toContain('Ah'); // Ace of hearts
    expect(deck).toContain('2c'); // 2 of clubs
  });
});

describe('hashSeed', () => {
  test('returns deterministic sha256 hex string', () => {
    const hash = hashSeed('test-seed');
    expect(typeof hash).toBe('string');
    expect(hash.length).toBe(64); // sha256 hex = 64 chars
    // Same input → same output
    expect(hashSeed('test-seed')).toBe(hash);
    // Different input → different output
    expect(hashSeed('other-seed')).not.toBe(hash);
  });
});

describe('shuffleDeck', () => {
  test('with same seeds returns same order', () => {
    const deck1 = createDeck();
    const deck2 = createDeck();
    const shuffled1 = shuffleDeck(deck1, 'server123', 'client456', 1);
    const shuffled2 = shuffleDeck(deck2, 'server123', 'client456', 1);
    expect(shuffled1).toEqual(shuffled2);
  });
});