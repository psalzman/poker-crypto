import { describe, it, expect } from 'vitest';
import { calculateRake } from '../../server/poker/rake.js';

describe('calculateRake', () => {
  it('3% of $50 pot is $1.50 (under $2 cap)', () => {
    const result = calculateRake(50, 'USD', 50000);
    expect(result.rake).toBe(1.5);
    expect(result.capped).toBe(false);
  });

  it('3% of $100 pot is $3, capped at $2', () => {
    const result = calculateRake(100, 'USD', 50000);
    expect(result.rake).toBe(2);
    expect(result.capped).toBe(true);
  });

  it('BTC pot is converted to USD before calculating rake', () => {
    const result = calculateRake(0.001, 'BTC', 50000);
    // 0.001 * 50000 = $50, 3% = $1.50
    expect(result.rake).toBe(1.5);
    expect(result.capped).toBe(false);
  });

  it('USDT pot uses potSize as-is', () => {
    const result = calculateRake(50, 'USDT', 50000);
    expect(result.rake).toBe(1.5);
    expect(result.capped).toBe(false);
  });

  it('zero pot returns zero rake', () => {
    const result = calculateRake(0, 'USD', 50000);
    expect(result.rake).toBe(0);
    expect(result.capped).toBe(false);
  });
});
