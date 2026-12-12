// client/src/api.js
// REST API client for poker-crypto backend.
// All requests include JWT from localStorage.

const API_BASE = import.meta.env?.VITE_API_BASE || '';  // Empty = same origin (Vite proxies API routes)

function getToken() {
  return localStorage.getItem('token') || '';
}

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (getToken()) {
    headers['Authorization'] = `Bearer ${getToken()}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

// Auth
export function signup(username, password, email = null, gpg_public_key = null) {
  return request('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ username, password, email, gpg_public_key }),
  });
}

export function login(username, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

// Player
export function getBalance() {
  return request('/player/balance');
}

export function getHandHistory(limit = 50, offset = 0) {
  return request(`/player/hands?limit=${limit}&offset=${offset}`);
}

export function verifyHand(handId) {
  return request(`/player/hands/${handId}/verify`);
}

// Wallet
export function deposit(currency, amount) {
  return request('/wallet/deposit', {
    method: 'POST',
    body: JSON.stringify({ currency, amount }),
  });
}

export function withdraw(currency, amount, address = null) {
  return request('/wallet/withdraw', {
    method: 'POST',
    body: JSON.stringify({ currency, amount, address }),
  });
}

export function getTransactions() {
  return request('/wallet/history');
}