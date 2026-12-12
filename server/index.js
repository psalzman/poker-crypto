import express from 'express';
import { createServer } from 'http';
import authRoutes from './routes/auth.js';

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
  const server = createServer(app);
  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

export { app };