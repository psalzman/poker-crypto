// tests/routes/wallet.test.js
import { describe, test, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

// Mock the database and redis before importing app
vi.mock('../../server/db.js', () => ({
  query: vi.fn(),
  pool: {}
}));

vi.mock('../../server/redis.js', () => ({
  getState: vi.fn(),
  setState: vi.fn(),
  redis: {}
}));

// Mock BTCPay Server API
vi.mock('axios', () => {
  const mockPost = vi.fn();
  const mockGet = vi.fn();
  
  const mockClient = {
    post: mockPost,
    get: mockGet,
    defaults: { baseURL: 'http://localhost:4943' }
  };
  
  const axiosMock = {
    create: vi.fn(() => mockClient),
    post: vi.fn(),
    get: vi.fn()
  };
  
  // Attach mocks for test access
  axiosMock.__mockPost = mockPost;
  axiosMock.__mockGet = mockGet;
  
  return {
    default: axiosMock
  };
});

import { app } from '../../server/index.js';
import { query } from '../../server/db.js';
import axios from 'axios';

describe('POST /wallet/deposit', () => {
  let token;
  const playerId = 1;

  beforeAll(() => {
    vi.clearAllMocks();
    
    // Create JWT token for authenticated player
    token = jwt.sign(
      { playerId, username: 'player1' },
      process.env.JWT_SECRET || 'dev-secret',
      { expiresIn: '7d' }
    );
  });

  test('deposit creates BTCPay invoice and returns address', async () => {
    // Mock player lookup for requireAuth (first query call)
    query.mockResolvedValueOnce({
      rows: [{
        id: playerId,
        username: 'player1',
        email: null,
        gpg_public_key: null
      }]
    });

    // Mock BTCPay createInvoice response
    axios.__mockPost.mockResolvedValueOnce({
      data: {
        id: 'inv_123',
        address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh'
      }
    });

    // Mock transaction insert (second query call)
    query.mockResolvedValueOnce({
      rows: [{
        id: 1,
        player_id: playerId,
        currency: 'BTC',
        amount: '0.001',
        type: 'deposit',
        status: 'pending',
        btcpay_invoice_id: 'inv_123'
      }]
    });

    const res = await request(app)
      .post('/wallet/deposit')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'BTC', amount: 0.001 })
      .expect(200);

    expect(res.body.btcpayInvoiceId).toBe('inv_123');
    expect(res.body.address).toBe('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh');
    expect(res.body.transactionId).toBe(1);
  });
});

describe('POST /wallet/withdraw', () => {
  let token;
  const playerId = 1;

  beforeAll(() => {
    vi.clearAllMocks();
    
    token = jwt.sign(
      { playerId, username: 'player1' },
      process.env.JWT_SECRET || 'dev-secret',
      { expiresIn: '7d' }
    );
  });

  test('withdrawal deducts fee and returns transaction ID', async () => {
    // Mock player lookup for requireAuth
    query.mockResolvedValueOnce({
      rows: [{
        id: playerId,
        username: 'player1',
        email: null,
        gpg_public_key: null
      }]
    });

    // Mock balance check (0.01 BTC balance)
    query.mockResolvedValueOnce({
      rows: [{ balance: '1000000' }] // 0.01 BTC in sats
    });

    // Mock transaction insert
    query.mockResolvedValueOnce({
      rows: [{ id: 2 }]
    });

    // Mock balance update
    query.mockResolvedValueOnce({
      rows: []
    });

    const res = await request(app)
      .post('/wallet/withdraw')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'BTC', amount: 0.005 })
      .expect(200);

    expect(res.body.transactionId).toBe(2);
    expect(res.body.amount).toBe(0.005);
    expect(res.body.fee).toBe(0.0001);
    expect(res.body.status).toBe('pending');
  });

  test('withdrawal fails with insufficient balance', async () => {
    // Mock player lookup for requireAuth
    query.mockResolvedValueOnce({
      rows: [{
        id: playerId,
        username: 'player1',
        email: null,
        gpg_public_key: null
      }]
    });

    // Mock balance check (0.00005 BTC balance - less than fee)
    query.mockResolvedValueOnce({
      rows: [{ balance: '5000' }] // 0.00005 BTC in sats
    });

    const res = await request(app)
      .post('/wallet/withdraw')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'BTC', amount: 0.001 })
      .expect(400);

    expect(res.body.error).toBe('Insufficient balance');
  });
});

describe('GET /wallet/history', () => {
  let token;
  const playerId = 1;

  beforeAll(() => {
    vi.clearAllMocks();
    
    token = jwt.sign(
      { playerId, username: 'player1' },
      process.env.JWT_SECRET || 'dev-secret',
      { expiresIn: '7d' }
    );
  });

  test('history returns transaction list', async () => {
    // Mock player lookup for requireAuth
    query.mockResolvedValueOnce({
      rows: [{
        id: playerId,
        username: 'player1',
        email: null,
        gpg_public_key: null
      }]
    });

    // Mock transaction history query
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          currency: 'BTC',
          amount: '0.001',
          type: 'deposit',
          status: 'completed',
          fee: '0',
          created_at: '2026-12-12T10:00:00Z'
        },
        {
          id: 2,
          currency: 'BTC',
          amount: '0.005',
          type: 'withdrawal',
          status: 'pending',
          fee: '0.0001',
          created_at: '2026-12-12T11:00:00Z'
        }
      ]
    });

    const res = await request(app)
      .get('/wallet/history')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.transactions).toHaveLength(2);
    expect(res.body.transactions[0].type).toBe('deposit');
    expect(res.body.transactions[1].type).toBe('withdrawal');
  });
});

describe('POST /webhooks/btcpay', () => {
  beforeAll(() => {
    vi.clearAllMocks();
  });

  test('invoice_paid credits player balance and marks transaction completed', async () => {
    // Mock transaction lookup by invoice ID
    query.mockResolvedValueOnce({
      rows: [{
        id: 1,
        player_id: 1,
        currency: 'BTC',
        amount: '0.001',
        type: 'deposit',
        status: 'pending',
        btcpay_invoice_id: 'inv_123'
      }]
    });

    // Mock transaction status update
    query.mockResolvedValueOnce({
      rows: [{ id: 1, status: 'completed' }]
    });

    // Mock player balance credit
    query.mockResolvedValueOnce({
      rows: []
    });

    const res = await request(app)
      .post('/webhooks/btcpay')
      .send({
        type: 'InvoicePaid',
        invoiceId: 'inv_123'
      })
      .expect(200);

    expect(res.body.status).toBe('credited');
    expect(res.body.transactionId).toBe(1);
  });

  test('non-invoice_paid event is ignored', async () => {
    const res = await request(app)
      .post('/webhooks/btcpay')
      .send({
        type: 'InvoiceReceivedPayment',
        invoiceId: 'inv_456'
      })
      .expect(200);

    expect(res.body.status).toBe('ignored');
  });
});