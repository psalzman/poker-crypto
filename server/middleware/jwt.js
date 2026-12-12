// server/middleware/jwt.js
import jwt from 'jsonwebtoken';
import { query } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  
  const token = authHeader.substring(7);
  
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // Fetch player from database
    const result = await query(
      'SELECT id, username, email, gpg_public_key FROM players WHERE id = $1',
      [decoded.playerId]
    );
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Player not found' });
    }
    
    req.player = result.rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}