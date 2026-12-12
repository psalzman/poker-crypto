// tests/poker/hand-evaluator.test.js
import { describe, test, expect } from 'vitest';
import { evaluateHand } from '../../server/poker/hand-evaluator.js';

describe('evaluateHand — rank comparisons', () => {
  test('royal flush beats straight flush', () => {
    const royal = evaluateHand(['Ah', 'Kh', 'Qh', 'Jh', 'Th', '2c', '3d']);
    const straightFlush = evaluateHand(['9h', '8h', '7h', '6h', '5h', '2c', '3d']);
    expect(royal.value).toBeGreaterThan(straightFlush.value);
  });

  test('four of a kind beats flush', () => {
    const quad = evaluateHand(['Ah', 'Ah', 'Ah', 'Ah', 'Kh', '2c', '3d']);
    // Flush: 5 hearts that are NOT consecutive (not a straight)
    const flush = evaluateHand(['Kh', 'Qh', '9h', '7h', '3h', '2c', '3d']);
    expect(quad.value).toBeGreaterThan(flush.value);
  });
});