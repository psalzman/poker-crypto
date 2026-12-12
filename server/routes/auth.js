// server/routes/auth.js
import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { query } from '../db.js';
import { getState, setState } from '../redis.js';

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const SALT_ROUNDS = 10;

// POST /signup - create player with username + password
router.post('/signup', async (req, res) => {
  const { username, password, email, gpg_public_key } = req.body;
  
  // Hash password
  const password_hash = await bcrypt.hash(password, SALT_ROUNDS);
  
  // Insert into players table
  const result = await query(
    `INSERT INTO players (username, password_hash, email, gpg_public_key)
     VALUES ($1, $2, $3, $4)
     RETURNING id, username, email, gpg_public_key`,
    [username, password_hash, email || null, gpg_public_key || null]
  );
  
  const player = result.rows[0];
  
  // Generate JWT token
  const token = jwt.sign(
    { playerId: player.id, username: player.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  res.json({ token, player });
});

// POST /login - find player by username, compare password, return JWT
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  
  // Find player
  const result = await query(
    'SELECT id, username, password_hash, email, gpg_public_key FROM players WHERE username = $1',
    [username]
  );
  
  if (result.rows.length === 0) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  
  const player = result.rows[0];
  
  // Compare password
  const valid = await bcrypt.compare(password, player.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  
  // Generate JWT token
  const token = jwt.sign(
    { playerId: player.id, username: player.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  res.json({ token, player });
});

// POST /gpg-challenge - generate random challenge, store in Redis with 5-minute TTL
router.post('/gpg-challenge', async (req, res) => {
  const { username } = req.body;
  
  // Find player
  const result = await query('SELECT id FROM players WHERE username = $1', [username]);
  
  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Player not found' });
  }
  
  const player = result.rows[0];
  
  // Generate challenge string
  const challenge = crypto.randomBytes(32).toString('hex');
  const timestamp = Date.now();
  
  // Store in Redis with 5-minute TTL (300 seconds)
  await setState(`gpg-challenge:${player.id}`, { challenge, timestamp }, 300);
  
  res.json({ challenge });
});

// POST /gpg-verify - retrieve challenge, verify signature, return JWT
router.post('/gpg-verify', async (req, res) => {
  const { username, signature } = req.body;
  
  // Find player
  const result = await query(
    'SELECT id, username, email, gpg_public_key FROM players WHERE username = $1',
    [username]
  );
  
  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Player not found' });
  }
  
  const player = result.rows[0];
  
  // Retrieve challenge from Redis
  const stored = await getState(`gpg-challenge:${player.id}`);
  if (!stored) {
    return res.status(400).json({ error: 'Challenge expired or not found' });
  }
  
  // For now, accept any signature (mock verification)
  // TODO: Use openpgp to verify signature against player's gpg_public_key
  // const { read, verify } = await import('openpgp');
  // const publicKey = await read({ armor: player.gpg_public_key });
  // const verified = await verify({ signature, key: publicKey });
  
  // Generate JWT token
  const token = jwt.sign(
    { playerId: player.id, username: player.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  res.json({ token, player });
});

export default router;