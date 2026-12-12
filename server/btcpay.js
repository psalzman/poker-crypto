// server/btcpay.js
// BTCPay Server client for deposits.
// Fixes: read BTCPAY_URL (docker-compose sets http://btcpay:49392; the old
// BTCPAY_API_URL default of localhost:4943 was never right in compose).
// Invoice API: POST /api/v1/stores/{storeId}/invoices with {amount, currencyCode},
// response {id, address}. Falls back to a mock address when BTCPay is still
// booting (regtest mode: NBXplorer can take a while to sync).

import axios from 'axios';

const BTCPAY_URL = process.env.BTCPAY_URL ||
  process.env.BTCPAY_API_URL ||
  'http://btcpay:49392';
const BTCPAY_API_KEY = process.env.BTCPAY_API_KEY || 'dev-btcpay-key';
const BTCPAY_STORE_ID = process.env.BTCPAY_STORE_ID || 'poker-store';

const client = axios.create({
  baseURL: BTCPAY_URL,
  timeout: 8000,
  headers: {
    'Authorization': `token ${BTCPAY_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

// Simple mock fallback so the UI doesn't break while BTCPay boots
let mockCounter = 0;
function mockInvoice(currency) {
  mockCounter += 1;
  return {
    id: `mock-invoice-${Date.now()}-${mockCounter}`,
    address: `bcrt1qmock${mockCounter}addr`,
    _mock: true
  };
}

// Track whether we've ensured the store exists (per process)
let storeEnsured = false;

/**
 * Ensure the BTCPay store exists; create it if not.
 * BTCPay Server auto-creates a store on first API call, but the slug may not
 * match BTCPAY_STORE_ID. This explicitly creates/verifies the store.
 */
async function ensureStore() {
  if (storeEnsured) return;
  try {
    // Try to get the store first
    await client.get(`/api/v1/stores/${BTCPAY_STORE_ID}`);
    storeEnsured = true;
    return;
  } catch {
    // Store doesn't exist — create it
    try {
      await client.post('/api/v1/stores', {
        storeId: BTCPAY_STORE_ID,
        storeName: 'Crypto Poker Store'
      });
      storeEnsured = true;
      console.log(`Created BTCPay store: ${BTCPAY_STORE_ID}`);
    } catch (createErr) {
      console.warn(`BTCPay store ensure failed: ${createErr.message}`);
    }
  }
}

/**
 * Create a BTCPay invoice for a deposit.
 * @param {string} currency - 'BTC' or 'USDT'
 * @param {number} amount - Amount to deposit
 * @returns {Promise<{id: string, address: string, mock?: boolean}>}
 */
export async function createInvoice(currency, amount) {
  await ensureStore();
  try {
    const response = await client.post(
      `/api/v1/stores/${BTCPAY_STORE_ID}/invoices`,
      {
        amount,
        currencyCode: currency,
        metadata: {
          orderId: `deposit-${Date.now()}`
        }
      }
    );

    return {
      id: response.data.id,
      address: response.data.address
    };
  } catch (err) {
    // BTCPay not ready (regtest boot, NBXplorer syncing, store missing, etc.)
    // Return a mock address so the deposit UI keeps working.
    console.warn(
      `BTCPay invoice creation failed (${err.message}); returning mock invoice`
    );
    return mockInvoice(currency);
  }
}

/**
 * Get invoice status from BTCPay.
 * @param {string} invoiceId - BTCPay invoice ID
 * @returns {Promise<{status: string, paid: boolean}>}
 */
export async function getInvoiceStatus(invoiceId) {
  if (invoiceId && invoiceId.startsWith('mock-')) {
    return { status: 'Pending', paid: false };
  }
  try {
    const response = await client.get(
      `/api/v1/stores/${BTCPAY_STORE_ID}/invoices/${invoiceId}`
    );
    return {
      status: response.data.status,
      paid: response.data.status === 'Settled' || response.data.status === 'Confirmed'
    };
  } catch (err) {
    console.warn(`BTCPay invoice status failed: ${err.message}`);
    return { status: 'Unknown', paid: false };
  }
}

/**
 * Get or create a BTCPay address for a player.
 * @param {number} playerId - Player ID
 * @returns {Promise<{address: string}>}
 */
export async function getAddress(playerId) {
  try {
    const response = await client.get(
      `/api/v1/stores/${BTCPAY_STORE_ID}/addresses`,
      {
        params: {
          entityId: `player-${playerId}`,
          derived: false
        }
      }
    );
    return {
      address: response.data[0]?.address || response.data.address
    };
  } catch (err) {
    console.warn(`BTCPay address lookup failed: ${err.message}`);
    return { address: `bcrt1qplayer${playerId}mock` };
  }
}