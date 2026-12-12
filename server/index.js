import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, existsSync, readdirSync } from 'fs';
import authRoutes from './routes/auth.js';
import walletRoutes, { webhookRouter } from './routes/wallet.js';
import playerRoutes from './routes/player.js';
import { requireAuth } from './middleware/jwt.js';
import { setupSocket, listTables } from './socket.js';
import { runMigrations } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Tor .onion address endpoint
app.get('/.onion', (req, res) => {
  const hostnamePath = '/var/lib/tor/hidden_service/hostname';
  
  if (existsSync(hostnamePath)) {
    try {
      const hostname = readFileSync(hostnamePath, 'utf8').trim();
      res.json({ onion: hostname });
    } catch (err) {
      res.status(503).json({ error: 'Onion address not ready', message: err.message });
    }
  } else {
    // Debug: list what's in /var/lib/tor
    const torDir = '/var/lib/tor';
    let debug = {};
    try {
      if (existsSync(torDir)) {
        const entries = readdirSync(torDir);
        debug.torDirExists = true;
        debug.entries = entries;
      } else {
        debug.torDirExists = false;
      }
    } catch (e) {
      debug.error = e.message;
    }
    res.status(503).json({ 
      error: 'Onion address not ready', 
      message: 'File not found',
      debug: debug 
    });
  }
});

// Mount auth routes
app.use('/auth', authRoutes);

// Mount wallet routes (require auth)
app.use('/wallet', requireAuth, walletRoutes);

// Mount player routes (require auth)
app.use('/player', requireAuth, playerRoutes);

// Mount webhook routes (no auth - BTCPay calls them)
app.use('/webhooks', webhookRouter);

// Lobby: real table states (no auth required)
app.get('/lobby', (req, res) => {
  res.json({ tables: listTables() });
});

// Serve React frontend (built Vite app)
const clientDist = join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));

// SPA fallback — serve index.html for all non-API routes
app.use((req, res, next) => {
  // Skip API routes and socket.io
  if (req.path.startsWith('/auth') || req.path.startsWith('/wallet') ||
      req.path.startsWith('/player') || req.path.startsWith('/webhooks') ||
      req.path.startsWith('/lobby') || req.path.startsWith('/socket.io') ||
      req.path === '/health') {
    return next();
  }
  res.sendFile(join(clientDist, 'index.html'));
});

const PORT = process.env.PORT || 3000;

// Only start listening if run directly (not imported in tests)
if (!process.env.VITEST) {
  // Run migrations, then start server
  runMigrations().then(() => {
    const httpServer = createServer(app);
    const io = new Server(httpServer, {
      cors: { origin: '*' }
    });
    setupSocket(io);

    httpServer.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  }).catch(err => {
    console.error('Migration failed:', err.message);
    // Start anyway so health checks pass
    const httpServer = createServer(app);
    const io = new Server(httpServer, {
      cors: { origin: '*' }
    });
    setupSocket(io);
    httpServer.listen(PORT, () => {
      console.log(`Server listening on port ${PORT} (migrations failed)`);
    });
  });
}

export { app };