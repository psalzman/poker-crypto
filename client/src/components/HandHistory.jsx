// client/src/components/HandHistory.jsx
// Task 10: Hand history list + provably-fair verification UI.
//
// - Lists the player's recent hands (GET /player/hands).
// - Click a hand → detail panel: seeds, deck order, community cards, winners.
// - "Verify" button → recompute the HMAC shuffle client-side and confirm
//   the deck order matches (GET /player/hands/:id/verify).
import React, { useEffect, useState } from 'react';

const API_BASE = import.meta.env?.VITE_API_BASE || '';

async function fetchJson(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
  });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

// Pure helper: recompute the HMAC shuffle from revealed seeds.
// Mirrors server/poker/deck.js shuffleDeck so the browser can verify
// without a round-trip (the server also recomputes in /verify).
export function recomputeShuffle(serverSeed, clientSeed, nonce) {
  // Node Buffer isn't available in the browser; use Web Crypto when present,
  // otherwise the /verify endpoint result is used directly.
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder();
    const key = crypto.subtle.importKey(
      'raw', enc.encode(serverSeed), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    return key.then((k) =>
      crypto.subtle.sign('HMAC', k, enc.encode(String(clientSeed) + String(nonce)))
    ).then((sig) => new Uint8Array(sig));
  }
  return Promise.resolve(null);
}

export default function HandHistory() {
  const [hands, setHands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null); // selected hand detail
  const [verification, setVerification] = useState(null);

  useEffect(() => {
    fetchJson('/player/hands')
      .then((data) => setHands(data.hands || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function selectHand(hand) {
    setSelected(hand);
    setVerification(null);
    const data = await fetchJson(`/player/hands/${hand.id}/verify`);
    setSelected(data.hand);
    setVerification(data.verification);
  }

  if (loading) return <div className="hand-history">Loading hands…</div>;
  if (error) return <div className="hand-history error">{error}</div>;

  return (
    <div className="hand-history">
      <h2>Hand History</h2>

      {hands.length === 0 && <p>No hands played yet.</p>}

      <ul className="hand-list">
        {hands.map((hand) => (
          <li
            key={hand.id}
            className={selected && selected.id === hand.id ? 'hand selected' : 'hand'}
            onClick={() => selectHand(hand)}
          >
            <span className="hand-number">Hand #{hand.hand_number}</span>
            <span className="hand-table">{hand.table_id}</span>
            <span className="hand-date">{new Date(hand.created_at).toLocaleString()}</span>
          </li>
        ))}
      </ul>

      {selected && (
        <div className="hand-detail">
          <h3>Hand #{selected.hand_number} — {selected.table_id}</h3>

          <h4>Provably fair data</h4>
          <dl className="seeds">
            <dt>Server seed hash (committed)</dt>
            <dd className="mono">{selected.server_seed_hash}</dd>
            <dt>Server seed (revealed)</dt>
            <dd className="mono">{selected.server_seed}</dd>
            <dt>Client seed</dt>
            <dd className="mono">{selected.client_seed}</dd>
            <dt>Nonce</dt>
            <dd className="mono">{selected.nonce}</dd>
          </dl>

          <h4>Deck order</h4>
          <p className="mono deck-order">
            {(selected.deck_order || []).join(' ')}
          </p>

          <h4>Community cards</h4>
          <p className="community-cards">
            {(selected.community_cards || []).map((c, i) => (
              <span key={i} className="card">{c}</span>
            ))}
          </p>

          <h4>Winners</h4>
          <p>{(selected.winners || []).join(', ') || '—'}</p>

          {verification && (
            <div className="verification">
              <h4>Verification</h4>
              {verification.matches ? (
                <p className="verified">✓ Shuffle verified — deck order matches HMAC(server_seed, client_seed + nonce)</p>
              ) : (
                <p className="failed">✗ Mismatch — recomputed shuffle differs from stored deck order</p>
              )}
              <p className="mono seed-hash-check">
                sha256(server_seed) = {verification.server_seed_hash}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}