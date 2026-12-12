import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.js';
import { setupSocket } from './socket.js';

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Mount auth routes
app.use('/auth', authRoutes);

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