import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import authRoutes from './routes/auth.js';
import walletRoutes, { webhookRouter } from './routes/wallet.js';
import playerRoutes from './routes/player.js';
import { requireAuth } from './middleware/jwt.js';
import { setupSocket } from './socket.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Mount auth routes
app.use('/auth', authRoutes);

// Mount wallet routes (require auth)
app.use('/wallet', requireAuth, walletRoutes);

// Mount player routes (require auth)
app.use('/player', requireAuth, playerRoutes);

// Mount webhook routes (no auth - BTCPay calls them)
app.use('/webhooks', webhookRouter);

// Serve React frontend (built Vite app)
const clientDist = join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));

// SPA fallback — serve index.html for all non-API routes
app.use((req, res, next) => {
  // Skip API routes and socket.io
  if (req.path.startsWith('/auth') || req.path.startsWith('/wallet') ||
      req.path.startsWith('/player') || req.path.startsWith('/webhooks') ||
      req.path.startsWith('/socket.io') || req.path === '/health') {
    return next();
  }
  res.sendFile(join(clientDist, 'index.html'));
});

const PORT = process.env.PORT || 3000;

// Only start listening if run directly (not imported in tests)
if (!process.env.VITEST) {
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  });
  setupSocket(io);

  httpServer.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

export { app };