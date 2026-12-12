// server/btcpay.js
import axios from 'axios';

const BTCPAY_API_URL = process.env.BTCPAY_API_URL || 'http://localhost:4943';
const BTCPAY_API_KEY = process.env.BTCPAY_API_KEY || 'dev-btcpay-key';
const BTCPAY_STORE_ID = process.env.BTCPAY_STORE_ID || 'poker-store';

const client = axios.create({
  baseURL: BTCPAY_API_URL,
  headers: {
    'Authorization': `token ${BTCPAY_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

/**
 * Create a BTCPay invoice for a deposit
 * @param {string} currency - 'BTC' or 'USDT'
 * @param {number} amount - Amount to deposit
 * @returns {Promise<{id: string, address: string}>} - Invoice ID and payment address
 */
export async function createInvoice(currency, amount) {
  const response = await client.post('/api/v1/stores/' + BTCPAY_STORE_ID + '/invoices', {
    currency,
    amount,
    metadata: {
      orderId: `deposit-${Date.now()}`
    }
  });

  return {
    id: response.data.id,
    address: response.data.address
  };
}

/**
 * Get invoice status from BTCPay
 * @param {string} invoiceId - BTCPay invoice ID
 * @returns {Promise<{status: string, paid: boolean}>}
 */
export async function getInvoiceStatus(invoiceId) {
  const response = await client.get('/api/v1/stores/' + BTCPAY_STORE_ID + '/invoices/' + invoiceId);

  return {
    status: response.data.status,
    paid: response.data.status === 'Settled' || response.data.status === 'Confirmed'
  };
}

/**
 * Get or create a BTCPay address for a player
 * @param {number} playerId - Player ID
 * @returns {Promise<{address: string}>}
 */
export async function getAddress(playerId) {
  // For now, use the invoice address as the player's deposit address
  // In a full implementation, this would use BTCPay's derived addresses API
  const response = await client.get('/api/v1/stores/' + BTCPAY_STORE_ID + '/addresses', {
    params: {
      entityId: `player-${playerId}`,
      derived: false
    }
  });

  return {
    address: response.data[0]?.address || response.data.address
  };
}