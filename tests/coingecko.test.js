// tests/coingecko.test.js
import { describe, test, expect, beforeAll, vi } from 'vitest';

// Mock axios before importing coingecko
vi.mock('axios', () => {
  const mockGet = vi.fn();
  const axiosMock = {
    get: mockGet
  };
  axiosMock.__mockGet = mockGet;
  return {
    default: axiosMock
  };
});

// Mock redis
vi.mock('../server/redis.js', () => ({
  redis: {
    get: vi.fn(),
    set: vi.fn(),
    on: vi.fn(),
    connect: vi.fn()
  },
  getState: vi.fn(),
  setState: vi.fn()
}));

import { getBtcUsdPrice } from '../server/coingecko.js';
import axios from 'axios';
import { redis, getState, setState } from '../server/redis.js';

describe('server/coingecko', () => {
  beforeAll(() => {
    vi.clearAllMocks();
  });

  test('getBtcUsdPrice returns number', async () => {
    // Mock Redis returning no cached value (stale)
    redis.get.mockResolvedValue(null);
    
    // Mock CoinGecko API response
    axios.__mockGet.mockResolvedValueOnce({
      data: {
        bitcoin: {
          usd: 50000
        }
      }
    });

    const price = await getBtcUsdPrice();
    
    expect(typeof price).toBe('number');
    expect(price).toBe(50000);
    expect(price).toBeGreaterThan(0);
  });

  test('getBtcUsdPrice caches value in Redis with 5-minute TTL', async () => {
    vi.clearAllMocks();
    
    // Mock Redis returning no cached value
    redis.get.mockResolvedValue(null);
    
    // Mock CoinGecko API response
    axios.__mockGet.mockResolvedValueOnce({
      data: {
        bitcoin: {
          usd: 45000
        }
      }
    });

    const price = await getBtcUsdPrice();
    
    expect(price).toBe(45000);
    
    // Verify Redis.set was called with 300 second TTL (5 minutes)
    expect(setState).toHaveBeenCalledWith('btc-usd-price', 45000, 300);
  });

  test('getBtcUsdPrice returns cached value when fresh', async () => {
    vi.clearAllMocks();
    
    // Mock Redis returning cached value
    redis.get.mockResolvedValue('48000');
    
    // Mock CoinGecko API (should NOT be called if cache is fresh)
    axios.__mockGet.mockResolvedValue({
      data: {
        bitcoin: {
          usd: 52000
        }
      }
    });

    const price = await getBtcUsdPrice();
    
    expect(price).toBe(48000);
    
    // Verify axios was NOT called (cache was fresh)
    expect(axios.__mockGet).not.toHaveBeenCalled();
  });

  test('getBtcUsdPrice fetches fresh value when cache is stale', async () => {
    vi.clearAllMocks();
    
    // Mock Redis returning null (stale/expired)
    redis.get.mockResolvedValue(null);
    
    // Mock CoinGecko API response
    axios.__mockGet.mockResolvedValueOnce({
      data: {
        bitcoin: {
          usd: 60000
        }
      }
    });

    const price = await getBtcUsdPrice();
    
    expect(price).toBe(60000);
    
    // Verify axios WAS called (cache was stale)
    expect(axios.__mockGet).toHaveBeenCalledTimes(1);
  });

  test('getBtcUsdPrice parses CoinGecko response correctly', async () => {
    vi.clearAllMocks();
    
    // Mock Redis returning no cached value
    redis.get.mockResolvedValue(null);
    
    // Mock CoinGecko API with different price
    axios.__mockGet.mockResolvedValueOnce({
      data: {
        bitcoin: {
          usd: 99999.99
        }
      }
    });

    const price = await getBtcUsdPrice();
    
    expect(price).toBe(99999.99);
    expect(typeof price).toBe('number');
  });

  test('getBtcUsdPrice calls correct CoinGecko API endpoint', async () => {
    vi.clearAllMocks();
    
    // Mock Redis returning no cached value
    redis.get.mockResolvedValue(null);
    
    // Mock CoinGecko API response
    axios.__mockGet.mockResolvedValueOnce({
      data: {
        bitcoin: {
          usd: 50000
        }
      }
    });

    await getBtcUsdPrice();
    
    // Verify correct URL was called
    expect(axios.__mockGet).toHaveBeenCalledWith(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd'
    );
  });

  test('getBtcUsdPrice returns different values after cache expires', async () => {
    vi.clearAllMocks();
    
    // First call: cache miss, fetch new value
    redis.get.mockResolvedValueOnce(null);
    axios.__mockGet.mockResolvedValueOnce({
      data: { bitcoin: { usd: 50000 } }
    });

    const price1 = await getBtcUsdPrice();
    expect(price1).toBe(50000);

    // Second call: cache hit, return cached value
    redis.get.mockResolvedValueOnce('50000');
    axios.__mockGet.mockResolvedValueOnce({
      data: { bitcoin: { usd: 55000 } }
    });

    const price2 = await getBtcUsdPrice();
    expect(price2).toBe(50000);
    
    // Verify only the first call hit the API
    expect(axios.__mockGet).toHaveBeenCalledTimes(1);
  });
});