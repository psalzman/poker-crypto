// client/src/components/WalletPanel.jsx
// Deposit/Withdrawal UI with balance display.

import { useEffect, useState } from 'react';
import { deposit, withdraw, getTransactions } from '../api.js';

export default function WalletPanel() {
  const [btcBalance, setBtcBalance] = useState('—');
  const [usdtBalance, setUsdtBalance] = useState('—');
  const [transactions, setTransactions] = useState([]);
  const [depositForm, setDepositForm] = useState({ currency: 'BTC', amount: '' });
  const [withdrawForm, setWithdrawForm] = useState({ currency: 'BTC', amount: '', address: '' });
  const [msg, setMsg] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadBalance();
    loadTransactions();
  }, []);

  async function loadBalance() {
    try {
      const data = await fetch('/player/balance', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
      });
      if (data.ok) {
        const result = await data.json();
        setBtcBalance(result.btc_balance_sats != null ? (result.btc_balance_sats / 1e8).toFixed(8) : '0');
        setUsdtBalance(result.usdt_balance != null ? parseFloat(result.usdt_balance).toFixed(2) : '0');
      }
    } catch {
      // Balance endpoint may not exist yet; show defaults
      setBtcBalance('0.00000000');
      setUsdtBalance('0.00');
    }
  }

  async function loadTransactions() {
    try {
      const data = await getTransactions();
      setTransactions(data.transactions || []);
    } catch {
      setTransactions([]);
    }
  }

  async function handleDeposit(e) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      const result = await deposit(depositForm.currency, parseFloat(depositForm.amount));
      setMsg(`Deposit created! Address: ${result.address || result.btcpayInvoiceId}`);
      loadBalance();
      loadTransactions();
    } catch (err) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleWithdraw(e) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      const result = await withdraw(withdrawForm.currency, parseFloat(withdrawForm.amount), withdrawForm.address || null);
      setMsg(`Withdrawal submitted! Tx: ${result.transactionId}`);
      loadBalance();
      loadTransactions();
    } catch (err) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="wallet-panel">
      <h1>Wallet</h1>

      <div className="wallet-balances">
        <div className="balance-card">
          <div className="label">BTC Balance</div>
          <div className="amount">{btcBalance} BTC</div>
        </div>
        <div className="balance-card">
          <div className="label">USDT Balance</div>
          <div className="amount">{usdtBalance} USDT</div>
        </div>
      </div>

      {/* Deposit Form */}
      <div className="wallet-form">
        <h3>Deposit</h3>
        <form onSubmit={handleDeposit}>
          <select
            value={depositForm.currency}
            onChange={(e) => setDepositForm({ ...depositForm, currency: e.target.value })}
          >
            <option value="BTC">BTC</option>
            <option value="USDT">USDT</option>
          </select>
          <input
            type="number"
            step="0.00001"
            placeholder="Amount"
            value={depositForm.amount}
            onChange={(e) => setDepositForm({ ...depositForm, amount: e.target.value })}
            required
          />
          <button type="submit" disabled={loading}>
            {loading ? '...' : 'Deposit'}
          </button>
        </form>
      </div>

      {/* Withdrawal Form */}
      <div className="wallet-form">
        <h3>Withdraw</h3>
        <form onSubmit={handleWithdraw}>
          <select
            value={withdrawForm.currency}
            onChange={(e) => setWithdrawForm({ ...withdrawForm, currency: e.target.value })}
          >
            <option value="BTC">BTC</option>
            <option value="USDT">USDT</option>
          </select>
          <input
            type="number"
            step="0.00001"
            placeholder="Amount"
            value={withdrawForm.amount}
            onChange={(e) => setWithdrawForm({ ...withdrawForm, amount: e.target.value })}
            required
          />
          <input
            type="text"
            placeholder="Address (BTC)"
            value={withdrawForm.address}
            onChange={(e) => setWithdrawForm({ ...withdrawForm, address: e.target.value })}
          />
          <button type="submit" disabled={loading}>
            {loading ? '...' : 'Withdraw'}
          </button>
        </form>
      </div>

      {msg && <p style={{ color: '#64ffda', marginTop: '1rem' }}>{msg}</p>}

      {/* Transaction History */}
      {transactions.length > 0 && (
        <div className="wallet-form" style={{ marginTop: '1.5rem' }}>
          <h3>Recent Transactions</h3>
          <div style={{ fontSize: '0.85rem', color: '#a8b2d1' }}>
            {transactions.slice(0, 10).map((tx) => (
              <div key={tx.id} style={{ padding: '0.25rem 0', borderBottom: '1px solid #0f3460' }}>
                {tx.type} — {tx.currency} {tx.amount} ({tx.status})
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}