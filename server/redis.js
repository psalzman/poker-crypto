import { createClient } from 'redis';

const redis = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
});

redis.on('error', (err) => console.error('Redis error:', err));

let connected = false;
async function ensureConnected() {
  if (!connected) {
    await redis.connect();
    connected = true;
  }
}

export async function getState(key) {
  await ensureConnected();
  const raw = await redis.get(key);
  return raw ? JSON.parse(raw) : null;
}

export async function setState(key, value, ttl) {
  await ensureConnected();
  const serialized = JSON.stringify(value);
  if (ttl) {
    await redis.set(key, serialized, { EX: ttl });
  } else {
    await redis.set(key, serialized);
  }
}

export { redis };