// server/coingecko.js
import axios from 'axios';
import { redis, getState, setState } from './redis.js';

const CACHE_KEY = 'btc-usd-price';
const CACHE_TTL = 300; // 5 minutes
const API_URL = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd';

export async function getBtcUsdPrice() {
  // Try to get cached value from Redis
  const cached = await redis.get(CACHE_KEY);
  
  if (cached !== null) {
    // Cache hit - return cached value
    return parseFloat(cached);
  }
  
  // Cache miss - fetch from CoinGecko API
  const response = await axios.get(API_URL);
  const price = response.data.bitcoin.usd;
  
  // Cache the value with 5-minute TTL
  await setState(CACHE_KEY, price, CACHE_TTL);
  
  return price;
}