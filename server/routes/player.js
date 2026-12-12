// server/routes/player.js
// Task 10: hand history + provably-fair verification endpoints.
import express from 'express';
import { query } from '../db.js';
import { createDeck, shuffleDeck, hashSeed } from '../poker/deck.js';

const router = express.Router();

// GET /player/hands — last 50 hands for the authenticated player (paginated)
router.get('/hands', async (req, res) => {
  const playerId = req.player.id;
  const limit = Math.min(parseInt(req.query.limit) || 50, 100);
  const offset = Math.max(parseInt(req.query.offset) || 0, 0);

  const result = await query(
    `SELECT id, table_id, hand_number, community_cards, pots, winners, created_at
     FROM hand_history
     WHERE player_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2 OFFSET $3`,
    [playerId, limit, offset]
  );

  res.json({ hands: result.rows });
});

// GET /player/hands/:id/verify — hand details + verification data.
// Server recomputes the HMAC shuffle from the revealed seeds and reports
// whether it matches the stored deck order; the client can do the same
// from the returned fields.
router.get('/hands/:id/verify', async (req, res) => {
  const playerId = req.player.id;
  const handId = parseInt(req.params.id);

  const result = await query(
    `SELECT id, player_id, table_id, hand_number,
            server_seed_hash, server_seed, client_seed, nonce,
            deck_order, community_cards, pots, winners, created_at
     FROM hand_history
     WHERE id = $1 AND player_id = $2`,
    [handId, playerId]
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Hand not found' });
  }

  const hand = result.rows[0];

  // Recompute the shuffle from the revealed seeds (provably fair check).
  // deck_order may arrive as JSON string or parsed object depending on driver.
  const storedDeck = typeof hand.deck_order === 'string'
    ? JSON.parse(hand.deck_order)
    : hand.deck_order;
  const recomputedDeck = shuffleDeck(createDeck(), hand.server_seed, hand.client_seed, hand.nonce);

  res.json({
    hand: {
      id: hand.id,
      table_id: hand.table_id,
      hand_number: hand.hand_number,
      server_seed_hash: hand.server_seed_hash,
      server_seed: hand.server_seed,
      client_seed: hand.client_seed,
      nonce: hand.nonce,
      deck_order: storedDeck,
      community_cards: hand.community_cards,
      pots: hand.pots,
      winners: hand.winners,
      created_at: hand.created_at
    },
    verification: {
      // Server-side recomputation of the HMAC shuffle
      recomputed_deck: recomputedDeck,
      matches: JSON.stringify(recomputedDeck) === JSON.stringify(storedDeck),
      // sha256(server_seed) must equal the committed hash from hand start
      server_seed_hash: hashSeed(hand.server_seed)
    }
  });
});

export default router;