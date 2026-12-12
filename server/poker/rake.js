/**
 * Calculate the rake for a poker hand.
 * 
 * @param {number} potSize - The total pot size
 * @param {string} currency - 'BTC', 'USD', or 'USDT'
 * @param {number} btcUsdPrice - Current BTC price in USD (used when currency is 'BTC')
 * @returns {{ rake: number, capped: boolean }} - The rake amount and whether it was capped
 */
export function calculateRake(potSize, currency, btcUsdPrice) {
  // Convert pot to USD if denominated in BTC
  const potUsd = (currency === 'BTC') ? potSize * btcUsdPrice : potSize;
  
  // Calculate 3% rake
  const rake = potUsd * 0.03;
  
  // Cap at $2 USD
  if (rake > 2) {
    return { rake: 2, capped: true };
  }
  
  return { rake, capped: false };
}
