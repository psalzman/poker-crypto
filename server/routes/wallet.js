// server/routes/wallet.js
import express from 'express';
import { query } from '../db.js';
import { createInvoice } from '../btcpay.js';

const router = express.Router();

// Withdrawal fees
const FEES = {
  BTC: 0.0001,
  USDT: 1.00
};

// POST /deposit - create BTCPay invoice for deposit
router.post('/deposit', async (req, res) => {
  const { currency, amount } = req.body;
  const playerId = req.player.id;

  // Create BTCPay invoice
  const invoice = await createInvoice(currency, amount);

  // Store transaction in DB
  const result = await query(
    `INSERT INTO transactions (player_id, currency, amount, type, status, btcpay_invoice_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [playerId, currency, amount, 'deposit', 'pending', invoice.id]
  );

  res.json({
    btcpayInvoiceId: invoice.id,
    address: invoice.address,
    transactionId: result.rows[0].id
  });
});

// POST /withdraw - create withdrawal transaction
router.post('/withdraw', async (req, res) => {
  const { currency, amount } = req.body;
  const playerId = req.player.id;

  // Get player balance
  const balanceResult = await query(
    `SELECT ${currency === 'BTC' ? 'btc_balance_sats' : 'usdt_balance'} as balance
     FROM players WHERE id = $1`,
    [playerId]
  );

  // Convert balance to main currency unit (BTC or USDT)
  let balance = parseFloat(balanceResult.rows[0].balance);
  if (currency === 'BTC') {
    balance = balance / 100000000; // Convert sats to BTC
  }

  const fee = FEES[currency];
  const totalRequired = amount + fee;

  // Check if player has enough balance
  if (balance < totalRequired) {
    return res.status(400).json({
      error: 'Insufficient balance',
      balance,
      required: totalRequired
    });
  }

  // Create withdrawal transaction
  const result = await query(
    `INSERT INTO transactions (player_id, currency, amount, type, status, fee)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [playerId, currency, amount, 'withdrawal', 'pending', fee]
  );

  // Deduct balance (including fee)
  if (currency === 'BTC') {
    await query(
      'UPDATE players SET btc_balance_sats = btc_balance_sats - $1 WHERE id = $2',
      [Math.round(totalRequired * 100000000), playerId] // Convert to sats
    );
  } else {
    await query(
      'UPDATE players SET usdt_balance = usdt_balance - $1 WHERE id = $2',
      [totalRequired, playerId]
    );
  }

  res.json({
    transactionId: result.rows[0].id,
    amount,
    fee,
    status: 'pending'
  });
});

// GET /history - get transaction history
router.get('/history', async (req, res) => {
  const playerId = req.player.id;
  const limit = parseInt(req.query.limit) || 50;

  const result = await query(
    `SELECT id, currency, amount, type, status, fee, created_at
     FROM transactions
     WHERE player_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [playerId, limit]
  );

  res.json({ transactions: result.rows });
});

export default router;

// Webhook router (no auth required - BTCPay calls it)
export const webhookRouter = express.Router();

// POST /webhooks/btcpay - handle BTCPay webhook events
webhookRouter.post('/btcpay', async (req, res) => {
  const { type, invoiceId } = req.body;

  // Only handle InvoicePaid events
  if (type !== 'InvoicePaid') {
    return res.json({ status: 'ignored' });
  }

  // Look up transaction by invoice ID
  const txResult = await query(
    'SELECT id, player_id, currency, amount, status FROM transactions WHERE btcpay_invoice_id = $1',
    [invoiceId]
  );

  if (txResult.rows.length === 0) {
    return res.status(404).json({ error: 'Transaction not found' });
  }

  const tx = txResult.rows[0];

  // Mark transaction as completed
  await query(
    'UPDATE transactions SET status = $1 WHERE id = $2',
    ['completed', tx.id]
  );

  // Credit player balance
  const amount = parseFloat(tx.amount);
  if (tx.currency === 'BTC') {
    const sats = Math.round(amount * 100000000);
    await query(
      'UPDATE players SET btc_balance_sats = btc_balance_sats + $1 WHERE id = $2',
      [sats, tx.player_id]
    );
  } else {
    await query(
      'UPDATE players SET usdt_balance = usdt_balance + $1 WHERE id = $2',
      [amount, tx.player_id]
    );
  }

  res.json({ status: 'credited', transactionId: tx.id });
});