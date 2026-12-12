// client/src/App.jsx
// Root component with React Router.
// Routes: / (lobby), /table/:id (poker table), /wallet, /history

import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import Lobby from './components/Lobby.jsx';
import PokerTable from './components/PokerTable.jsx';
import HandHistory from './components/HandHistory.jsx';
import WalletPanel from './components/WalletPanel.jsx';
import { login as apiLogin, signup as apiSignup } from './api.js';
import { getSocket, disconnectSocket } from './sockets.js';
import './App.css';

function AuthForm({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const fn = mode === 'login' ? apiLogin : apiSignup;
      const result = mode === 'login'
        ? await fn(username, password)
        : await fn(username, password, email || null);
      localStorage.setItem('token', result.token);
      onLogin(result.player);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-form">
      <h2>{mode === 'login' ? 'Login' : 'Sign Up'}</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {mode === 'signup' && (
          <input
            type="email"
            placeholder="Email (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? '...' : (mode === 'login' ? 'Login' : 'Sign Up')}
        </button>
      </form>
      <p>
        {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
        <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Sign Up' : 'Login'}
        </button>
      </p>
    </div>
  );
}

function AppShell({ player, onLogout }) {
  return (
    <div className="app-shell">
      <nav className="app-nav">
        <Link to="/" className="nav-brand">♠ Crypto Poker</Link>
        <div className="nav-links">
          <Link to="/">Lobby</Link>
          <Link to="/wallet">Wallet</Link>
          <Link to="/history">History</Link>
          <span className="nav-player">{player?.username}</span>
          <button className="link-btn" onClick={onLogout}>Logout</button>
        </div>
      </nav>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Lobby />} />
          <Route path="/table/:id" element={<PokerTable player={player} />} />
          <Route path="/wallet" element={<WalletPanel />} />
          <Route path="/history" element={<HandHistory />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const [player, setPlayer] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Check if we have a stored token and try to auto-login
    const token = localStorage.getItem('token');
    const savedPlayer = localStorage.getItem('player');
    if (token && savedPlayer) {
      try {
        setPlayer(JSON.parse(savedPlayer));
        getSocket(token);
      } catch {
        localStorage.removeItem('token');
        localStorage.removeItem('player');
      }
    }
    setChecking(false);
  }, []);

  function handleLogin(playerData) {
    setPlayer(playerData);
    localStorage.setItem('player', JSON.stringify(playerData));
    getSocket(localStorage.getItem('token'));
  }

  function handleLogout() {
    disconnectSocket();
    localStorage.removeItem('token');
    localStorage.removeItem('player');
    setPlayer(null);
  }

  if (checking) return <div className="loading">Loading...</div>;

  return (
    <BrowserRouter>
      {player ? (
        <AppShell player={player} onLogout={handleLogout} />
      ) : (
        <AuthForm onLogin={handleLogin} />
      )}
    </BrowserRouter>
  );
}