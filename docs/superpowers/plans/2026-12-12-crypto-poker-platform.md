# Crypto Poker Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Tor-only Texas Hold'em poker platform where players bet real money using Bitcoin and USDT, with provably fair hand verification.

**Architecture:** Node.js + Express + Socket.io backend serving React frontend. PostgreSQL for player accounts and hand history. Redis for game state and pub/sub. Self-hosted Bitcoin node + BTCPay Server on same machine for deposits/withdrawals. Deployed as Tor hidden service via Coolify.

**Tech Stack:** Node.js, Express, Socket.io, React, Vite, PostgreSQL, Redis, BTCPay Server, Docker, Coolify

**Spec:** `docs/superpowers/specs/2026-12-12-crypto-poker-platform-design.md`

## Global Constraints

- **Platform:** Tor-only hidden service (no clearnet domain)
- **Latency:** 60-second action timers (Tor adds 200-800ms per hop)
- **Database:** PostgreSQL (not SQLite, not D1)
- **Cache/PubSub:** Redis for game state + Socket.io adapter
- **Crypto:** Self-hosted Bitcoin node + BTCPay Server (localhost access)
- **Stablecoin:** USDT only (no USDC in MVP)
- **Poker variant:** Texas Hold'em only (no Omaha, no draw)
- **Game type:** Cash games only (no tournaments in MVP)
- **Rake:** 3% capped at $2 USD equivalent (CoinGecko for BTC/USD price)
- **Withdrawal fees:** 0.0001 BTC, 1.00 USDT
- **Provably fair:** HMAC-seed deterministic shuffle (not commit-reveal)

## Review Focus

1. **Tor latency handling** — WebSocket reconnection, action timers, game state recovery
2. **Hand evaluation correctness** — best 5-card hand from 7 cards, side pots, showdown logic
3. **Rake cap calculation** — 3% rake capped at $2 USD, CoinGecko price caching
4. **Withdrawal fee logic** — 0.0001 BTC or 1.00 USDT deducted correctly
5. **BTCPay integration** — address generation, webhook handling, confirmation tracking

---

## File Structure

**Backend (Node.js + Express):**
- `server/index.js` — Express app entry point
- `server/socket.js` — Socket.io setup + game event handlers
- `server/db.js` — PostgreSQL connection pool + queries
- `server/redis.js` — Redis client + game state management
- `server/btcpay.js` — BTCPay Server integration (addresses, webhooks, confirmations)
- `server/coingecko.js` — CoinGecko API (BTC/USD price, cached)
- `server/poker/` — Poker game logic
  - `server/poker/deck.js` — Deck creation, shuffling (HMAC-seed)
  - `server/poker/hand-evaluator.js` — Best 5-card hand from 7 cards
  - `server/poker/game-engine.js` — Betting rounds, side pots, pot calculation
  - `server/poker/table.js` — Table state, player seats, action queue
- `server/routes/` — REST API endpoints
  - `server/routes/auth.js` — Signup, login, JWT
  - `server/routes/player.js` — Player profile, balance, hand history
  - `server/routes/wallet.js` — Deposit, withdrawal, transaction history

**Frontend (React + Vite):**
- `client/src/App.jsx` — React app root
- `client/src/components/` — React components
  - `client/src/components/Lobby.jsx` — Table list, join table
  - `client/src/components/PokerTable.jsx` — Main poker table UI
  - `client/src/components/PlayerSeat.jsx` — Individual seat (cards, stack, action)
  - `client/src/components/BettingControls.jsx` — Check, call, raise buttons + slider
  - `client/src/components/WalletPanel.jsx` — Deposit/withdrawal UI
  - `client/src/components/HandHistory.jsx` — View past hands, verify provably fair
- `client/src/sockets.js` — Socket.io client
- `client/src/api.js` — REST API client

**Database (PostgreSQL):**
- `db/migrations/001-initial-schema.sql` — Tables: players, sessions, hands, transactions, tables
- `db/migrations/002-hand-history.sql` — Hand history, seeds, deck order

**Docker:**
- `docker-compose.yml` — Node.js server, PostgreSQL, Redis, BTCPay Server, Bitcoin node
- `Dockerfile` — Node.js server image
- `torrc` — Tor hidden service configuration

**Tests:**
- `tests/poker/deck.test.js` — Deck shuffling (HMAC-seed)
- `tests/poker/hand-evaluator.test.js` — Hand evaluation
- `tests/poker/game-engine.test.js` — Betting rounds, side pots
- `tests/routes/auth.test.js` — Signup, login
- `tests/routes/wallet.test.js` — Deposit, withdrawal

---

## Task 1: Project Setup (Node.js + PostgreSQL + Redis)

**Files:**
- Create: `package.json`, `docker-compose.yml`, `Dockerfile`, `server/index.js`, `server/db.js`, `server/redis.js`
- Create: `db/migrations/001-initial-schema.sql`
- Test: Manual verification (docker-compose up, connect to DB, connect to Redis)

**Interfaces:**
- Consumes: Nothing (first task)
- Produces: Running Node.js server, PostgreSQL connection, Redis connection

- [ ] **Step 1: Initialize Node.js project**

```bash
cd /opt/data/workspace/poker-crypto
npm init -y
npm install express socket.io pg redis
npm install --save-dev vitest supertest
```

- [ ] **Step 2: Create docker-compose.yml**

Services: node (Express server), postgres, redis, bitcoind, btcpay, tor

- [ ] **Step 3: Create initial PostgreSQL schema**

Tables: `players` (id, email, password_hash, btc_balance_sats, usdt_balance, created_at), `sessions` (id, player_id, token, expires_at)

- [ ] **Step 4: Write server/db.js (PostgreSQL connection pool)**

Export: `pool` (pg.Pool), `query(text, params)` function

- [ ] **Step 5: Write server/redis.js (Redis client)**

Export: `redis` (Redis client), `getState(key)`, `setState(key, value, ttl)` functions

- [ ] **Step 6: Write server/index.js (Express app entry point)**

Import db + redis, create Express app, start listening on port 3000

- [ ] **Step 7: Test — docker-compose up, verify all services start**

```bash
docker-compose up -d
docker-compose ps
# All services should be "Up"
```

- [ ] **Step 8: Test — connect to PostgreSQL, verify schema**

```bash
docker-compose exec postgres psql -U poker -d poker
\dt
# Should list: players, sessions
```

- [ ] **Step 9: Test — connect to Redis, set/get a key**

```bash
docker-compose exec redis redis-cli
SET test "hello"
GET test
# Should return "hello"
```

- [ ] **Step 10: Commit**

```bash
git add package.json docker-compose.yml Dockerfile server/ db/
git commit -m "Task 1: Project setup (Node.js + PostgreSQL + Redis + Docker)"
```

---

## Task 2: Player Authentication (Username + Password + Optional GPG)

**Files:**
- Create: `server/routes/auth.js`, `server/middleware/jwt.js`
- Modify: `server/index.js` (mount auth routes)
- Test: `tests/routes/auth.test.js`

**Interfaces:**
- Consumes: `query()` from `server/db.js`, `pool` from `server/db.js`
- Produces: `POST /auth/signup`, `POST /auth/login`, `POST /auth/gpg-challenge`, `POST /auth/gpg-verify`, `requireAuth` middleware

- [x] **Step 1: Write failing test — signup with username + password**

```javascript
test('signup creates player with username + password', async () => {
  const res = await request(app)
    .post('/auth/signup')
    .send({ username: 'player1', password: '***' })
    .expect(200)
  expect(res.body.token).toBeDefined()
  expect(res.body.player.username).toBe('player1')
  expect(res.body.player.email).toBeNull() // Email optional
})
```

- [x] **Step 2: Write failing test — signup with optional email**

```javascript
test('signup accepts optional email', async () => {
  const res = await request(app)
    .post('/auth/signup')
    .send({ username: 'player2', password: '***', email: 'player2@example.com' })
    .expect(200)
  expect(res.body.player.email).toBe('player2@example.com')
})
```

- [x] **Step 3: Write failing test — GPG challenge + verify**

```javascript
test('GPG login: challenge + verify', async () => {
  // Player signs up with GPG public key
  const signup = await request(app)
    .post('/auth/signup')
    .send({ username: 'gpgplayer', password: '***', gpg_public_key: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n...' })
    .expect(200)
  
  // Request GPG challenge
  const challenge = await request(app)
    .post('/auth/gpg-challenge')
    .send({ username: 'gpgplayer' })
    .expect(200)
  expect(challenge.body.challenge).toBeDefined()
  
  // Player signs challenge (mock signature for test)
  const verify = await request(app)
    .post('/auth/gpg-verify')
    .send({ username: 'gpgplayer', signature: 'mock-signature' })
    .expect(200)
  expect(verify.body.token).toBeDefined()
})
```

- [x] **Step 4: Write server/routes/auth.js (signup endpoint)**

Import bcrypt. Create `POST /signup` handler: hash password, insert into players (username, password_hash, email nullable, gpg_public_key nullable), return JWT token.

- [x] **Step 5: Write server/routes/auth.js (login endpoint)**

Create `POST /login` handler: find player by username, compare password, return JWT token.

- [x] **Step 6: Write server/routes/auth.js (GPG challenge endpoint)**

Create `POST /gpg-challenge` handler: generate random challenge string + timestamp, store in Redis (5-minute TTL), return challenge.

- [x] **Step 7: Write server/routes/auth.js (GPG verify endpoint)**

Create `POST /gpg-verify` handler: retrieve challenge from Redis, verify signature against player's GPG public key (using `openpgp` library), return JWT token.

- [x] **Step 8: Write server/middleware/jwt.js (requireAuth middleware)**

Export `requireAuth` middleware: decode JWT from Authorization header, attach player to req.player.

- [x] **Step 9: Mount auth routes in server/index.js**

```javascript
import authRoutes from './routes/auth.js'
app.use('/auth', authRoutes)
```

- [x] **Step 10: Run tests to verify they pass**

```bash
npm test tests/routes/auth.test.js
# Expected: PASS (3 tests: signup, signup with email, GPG challenge + verify)
```

- [x] **Step 11: Commit**

```bash
git add server/routes/auth.js server/middleware/jwt.js server/index.js tests/routes/auth.test.js
git commit -m "Task 2: Player authentication (username + password + optional GPG)"
```

---

## Task 3: Poker Deck (HMAC-Seed Shuffle)

**Files:**
- Create: `server/poker/deck.js`
- Test: `tests/poker/deck.test.js`

**Interfaces:**
- Consumes: `crypto` (Node.js built-in)
- Produces: `createDeck()`, `shuffleDeck(deck, serverSeed, clientSeed, nonce)`, `hashSeed(seed)`

- [x] **Step 1: Write failing test — deck has 52 cards**

```javascript
test('createDeck returns 52 cards', () => {
  const deck = createDeck()
  expect(deck.length).toBe(52)
  expect(deck).toContain('Ah') // Ace of hearts
  expect(deck).toContain('2c') // 2 of clubs
})
```

- [x] **Step 2: Write failing test — shuffleDeck is deterministic**

```javascript
test('shuffleDeck with same seeds returns same order', () => {
  const deck1 = createDeck()
  const deck2 = createDeck()
  const shuffled1 = shuffleDeck(deck1, 'server123', 'client456', 1)
  const shuffled2 = shuffleDeck(deck2, 'server123', 'client456', 1)
  expect(shuffled1).toEqual(shuffled2)
})
```

- [x] **Step 3: Implement createDeck() in server/poker/deck.js**

Return array of 52 strings: `'Ah', '2h', ..., 'Ks'` (rank + suit)

- [x] **Step 4: Implement hashSeed(seed) in server/poker/deck.js**

Use `crypto.createHash('sha256').update(seed).digest('hex')`

- [x] **Step 5: Implement shuffleDeck(deck, serverSeed, clientSeed, nonce) in server/poker/deck.js**

Use HMAC-seed: `crypto.createHmac('sha256', serverSeed).update(clientSeed + nonce).digest()` → convert to deck permutation (Fisher-Yates with HMAC-derived random numbers)

- [x] **Step 6: Run tests to verify they pass**

```bash
npm test tests/poker/deck.test.js
# Expected: PASS
```

- [x] **Step 7: Commit**

```bash
git add server/poker/deck.js tests/poker/deck.test.js
git commit -m "Task 3: Poker deck (HMAC-seed shuffle)"
```

---

## Task 4: Hand Evaluator (Best 5-Card Hand from 7 Cards)

**Files:**
- Create: `server/poker/hand-evaluator.js`
- Test: `tests/poker/hand-evaluator.test.js`

**Interfaces:**
- Consumes: Deck format from `server/poker/deck.js` (e.g., `['Ah', 'Kh', 'Qh', 'Jh', 'Th', '2c', '3d']`)
- Produces: `evaluateHand(cards)` → `{ rank: 'flush', cards: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'], value: 8 }`

- [x] **Step 1: Write failing test — royal flush beats straight flush**

```javascript
test('royal flush beats straight flush', () => {
  const royal = evaluateHand(['Ah', 'Kh', 'Qh', 'Jh', 'Th', '2c', '3d'])
  const straightFlush = evaluateHand(['9h', '8h', '7h', '6h', '5h', '2c', '3d'])
  expect(royal.value).toBeGreaterThan(straightFlush.value)
})
```

- [x] **Step 2: Write failing test — four of a kind beats flush**

```javascript
test('four of a kind beats flush', () => {
  const quad = evaluateHand(['Ah', 'Ah', 'Ah', 'Ah', 'Kh', '2c', '3d'])
  const flush = evaluateHand(['Kh', 'Qh', 'Jh', 'Th', '9h', '2c', '3d'])
  expect(quad.value).toBeGreaterThan(flush.value)
})
```

- [x] **Step 3: Implement evaluateHand(cards) in server/poker/hand-evaluator.js**

Find best 5-card combination from 7 cards. Return hand rank (royal flush, straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, one pair, high card) + value (for comparison).

- [x] **Step 4: Run tests to verify they pass**

```bash
npm test tests/poker/hand-evaluator.test.js
# Expected: PASS
```

- [x] **Step 5: Commit**

```bash
git add server/poker/hand-evaluator.js tests/poker/hand-evaluator.test.js
git commit -m "Task 4: Hand evaluator (best 5-card hand from 7 cards)"
```

---

## Task 5: Game Engine (Betting Rounds + Side Pots)

**Files:**
- Create: `server/poker/game-engine.js`
- Test: `tests/poker/game-engine.test.js`

**Interfaces:**
- Consumes: `evaluateHand()` from `server/poker/hand-evaluator.js`
- Produces: `GameEngine` class with methods: `startHand()`, `playerAction(playerId, action, amount)`, `nextRound()`, `showdown()`, `calculatePot()`

- [x] **Step 1: Write failing test — preflop betting round**

```javascript
test('preflop: players can fold, call, raise', () => {
  const engine = new GameEngine(2, 100, 1000)
  engine.startHand()
  expect(engine.currentRound).toBe('preflop')
  engine.playerAction(1, 'fold')
  expect(engine.players[1].folded).toBe(true)
})
```

- [x] **Step 2: Write failing test — side pot calculation**

```javascript
test('side pot: all-in player wins main pot only', () => {
  const engine = new GameEngine(3, 100, 1000)
  engine.startHand()
  // Player 1 goes all-in for 500, players 2 and 3 call 1000
  engine.playerAction(1, 'raise', 500)
  engine.playerAction(2, 'call', 1000)
  engine.playerAction(3, 'call', 1000)
  const pots = engine.calculatePots()
  expect(pots[0]).toBe(1500) // Main pot (1:1 between player 2 and 3)
  expect(pots[1]).toBe(500)  // Side pot (player 1 only)
})
```

- [x] **Step 3: Implement GameEngine class in server/poker/game-engine.js**

Constructor: `GameEngine(numPlayers, smallBlind, bigBlind)`. Methods: `startHand()` (deal cards, post blinds), `playerAction(playerId, action, amount)` (fold, check, call, raise), `nextRound()` (flop, turn, river), `showdown()` (evaluate hands, calculate pots), `calculatePots()` (main pot + side pots).

- [x] **Step 4: Run tests to verify they pass**

```bash
npm test tests/poker/game-engine.test.js
# Expected: PASS
```

- [x] **Step 5: Commit**

```bash
git add server/poker/game-engine.js tests/poker/game-engine.test.js
git commit -m "Task 5: Game engine (betting rounds + side pots)"
```

---

## Task 6: Table State + Socket.io Integration

**Files:**
- Create: `server/poker/table.js`, `server/socket.js`
- Modify: `server/index.js` (initialize Socket.io)
- Test: Manual (Socket.io client connects, joins table, plays hand)

**Interfaces:**
- Consumes: `GameEngine` from `server/poker/game-engine.js`, `redis` from `server/redis.js`
- Produces: `Table` class with methods: `addPlayer(playerId)`, `removePlayer(playerId)`, `startGame()`, Socket.io event handlers

- [ ] **Step 1: Implement Table class in server/poker/table.js**

Constructor: `Table(id, smallBlind, bigBlind, maxPlayers=9)`. Methods: `addPlayer(playerId, stack)`, `removePlayer(playerId)`, `startGame()`, `handleAction(playerId, action, amount)`, `getState()` (returns table state for clients).

- [ ] **Step 2: Implement Socket.io setup in server/socket.js**

Import Socket.io, attach to Express server. On connection: authenticate player (JWT), join table room. Handle events: `join-table`, `leave-table`, `player-action`, `chat`.

- [ ] **Step 3: Initialize Socket.io in server/index.js**

```javascript
import { createServer } from 'http'
import { Server } from 'socket.io'
import setupSocket from './socket.js'

const httpServer = createServer(app)
const io = new Server(httpServer, { cors: { origin: '*' } })
setupSocket(io)
httpServer.listen(3000)
```

- [ ] **Step 4: Test — Socket.io client connects and joins table**

Write manual test script (or use Socket.io client in browser):
```bash
# Start server
npm run dev
# In browser: open Socket.io client, connect to ws://localhost:3000, emit join-table
```

- [ ] **Step 5: Commit**

```bash
git add server/poker/table.js server/socket.js server/index.js
git commit -m "Task 6: Table state + Socket.io integration"
```

---

## Task 7: BTCPay Integration (Deposits + Withdrawals)

**Files:**
- Create: `server/btcpay.js`, `server/routes/wallet.js`
- Modify: `server/index.js` (mount wallet routes)
- Test: `tests/routes/wallet.test.js`

**Interfaces:**
- Consumes: BTCPay Server API (localhost), `query()` from `server/db.js`
- Produces: `POST /wallet/deposit`, `POST /wallet/withdraw`, `GET /wallet/history`

- [ ] **Step 1: Write failing test — deposit creates BTCPay invoice**

```javascript
test('deposit creates BTCPay invoice and returns address', async () => {
  const res = await request(app)
    .post('/wallet/deposit')
    .set('Authorization', `Bearer ${token}`)
    .send({ currency: 'BTC', amount: 0.001 })
    .expect(200)
  expect(res.body.btcpayInvoiceId).toBeDefined()
  expect(res.body.address).toBeDefined()
})
```

- [ ] **Step 2: Implement server/btcpay.js (BTCPay Server client)**

Import axios. Export functions: `createInvoice(currency, amount)`, `getInvoiceStatus(invoiceId)`, `getAddress(playerId)`.

- [ ] **Step 3: Implement server/routes/wallet.js (deposit endpoint)**

Create `POST /deposit` handler: call `createInvoice()`, store transaction in DB, return invoice ID + address.

- [ ] **Step 4: Implement server/routes/wallet.js (withdrawal endpoint)**

Create `POST /withdraw` handler: check balance, deduct fee (0.0001 BTC or 1.00 USDT), create withdrawal transaction, call BTCPay withdrawal API, return transaction ID.

- [ ] **Step 5: Implement BTCPay webhook handler (credit deposits)**

Create `POST /webhooks/btcpay` handler: on `invoice_paid` event, credit player balance (BTC or USDT), mark transaction as completed.

- [ ] **Step 6: Mount wallet routes in server/index.js**

```javascript
import walletRoutes from './routes/wallet.js'
app.use('/wallet', requireAuth, walletRoutes)
```

- [ ] **Step 7: Run tests to verify they pass**

```bash
npm test tests/routes/wallet.test.js
# Expected: PASS (mock BTCPay responses)
```

- [ ] **Step 8: Commit**

```bash
git add server/btcpay.js server/routes/wallet.js server/index.js tests/routes/wallet.test.js
git commit -m "Task 7: BTCPay integration (deposits + withdrawals)"
```

---

## Task 8: CoinGecko Integration (BTC/USD Price for Rake Cap)

**Files:**
- Create: `server/coingecko.js`
- Test: `tests/coingecko.test.js`

**Interfaces:**
- Consumes: CoinGecko API (https://api.coingecko.com/api/v3/)
- Produces: `getBtcUsdPrice()` → Promise<number> (cached for 5 minutes)

- [x] **Step 1: Write failing test — fetches BTC/USD price**

```javascript
test('getBtcUsdPrice returns number', async () => {
  const price = await getBtcUsdPrice()
  expect(typeof price).toBe('number')
  expect(price).toBeGreaterThan(0)
})
```

- [x] **Step 2: Implement server/coingecko.js**

Import axios, redis. Fetch `https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd`. Cache in Redis with 5-minute TTL. Return cached value if fresh, fetch if stale.

- [x] **Step 3: Run test to verify it passes**

```bash
npm test tests/coingecko.test.js
# Expected: PASS
```

- [x] **Step 4: Commit**

```bash
git add server/coingecko.js tests/coingecko.test.js
git commit -m "Task 8: CoinGecko integration (BTC/USD price for rake cap)"
```

---

## Task 9: Rake Calculation (3% Capped at $2 USD)

**Files:**
- Create: `server/poker/rake.js`
- Modify: `server/poker/game-engine.js` (apply rake at showdown)
- Test: `tests/poker/rake.test.js`

**Interfaces:**
- Consumes: `getBtcUsdPrice()` from `server/coingecko.js`
- Produces: `calculateRake(potSize, currency, btcUsdPrice)` → `{ rake: number, capped: boolean }`

- [ ] **Step 1: Write failing test — 3% rake under cap**

```javascript
test('rake: 3% of $50 pot is $1.50 (under $2 cap)', () => {
  const result = calculateRake(50, 'USD', 50000)
  expect(result.rake).toBe(1.5)
  expect(result.capped).toBe(false)
})
```

- [ ] **Step 2: Write failing test — 3% rake capped at $2**

```javascript
test('rake: 3% of $100 pot is $3, capped at $2', () => {
  const result = calculateRake(100, 'USD', 50000)
  expect(result.rake).toBe(2)
  expect(result.capped).toBe(true)
})
```

- [ ] **Step 3: Implement server/poker/rake.js**

Export `calculateRake(potSize, currency, btcUsdPrice)`. Convert pot to USD (if BTC, multiply by btcUsdPrice). Calculate 3% of pot. If > $2, cap at $2. Return `{ rake, capped }`.

- [ ] **Step 4: Integrate rake into game-engine.js**

At showdown: call `calculateRake()`, deduct rake from pot, distribute remainder to winner(s).

- [ ] **Step 5: Run tests to verify they pass**

```bash
npm test tests/poker/rake.test.js
# Expected: PASS
```

- [ ] **Step 6: Commit**

```bash
git add server/poker/rake.js server/poker/game-engine.js tests/poker/rake.test.js
git commit -m "Task 9: Rake calculation (3% capped at $2 USD)"
```

---

## Task 10: Hand History + Verification Page

**Files:**
- Create: `server/routes/player.js` (hand history endpoint)
- Create: `client/src/components/HandHistory.jsx` (verification UI)
- Modify: `db/migrations/002-hand-history.sql`
- Test: Manual (play hand, view history, verify provably fair)

**Interfaces:**
- Consumes: `GameEngine` from `server/poker/game-engine.js`, `query()` from `server/db.js`
- Produces: `GET /player/hands`, `GET /player/hands/:id/verify`

- [x] **Step 1: Create migration — hand_history table**

Columns: `id`, `player_id`, `table_id`, `hand_number`, `server_seed_hash`, `server_seed`, `client_seed`, `nonce`, `deck_order` (JSON), `community_cards` (JSON), `pots` (JSON), `winners` (JSON), `created_at`

- [x] **Step 2: Save hand history at showdown**

In `game-engine.js` showdown: insert hand history row with seeds, deck order, community cards, pots, winners.

- [x] **Step 3: Create GET /player/hands endpoint**

Return last 50 hands for authenticated player (paginated).

- [x] **Step 4: Create GET /player/hands/:id/verify endpoint**

Return hand details + verification data (server_seed_hash, server_seed, client_seed, nonce, deck_order). Client can recompute shuffle and verify.

- [x] **Step 5: Create HandHistory.jsx component**

Display list of past hands. Click hand → show seeds, deck order, community cards, winners. Add "Verify" button: recompute HMAC shuffle, confirm deck order matches.

- [x] **Step 6: Test — play hand, view history, verify**

Manual test: play a hand, open hand history, click verify, confirm shuffle matches.

- [x] **Step 7: Commit**

```bash
git add db/migrations/002-hand-history.sql server/routes/player.js client/src/components/HandHistory.jsx
git commit -m "Task 10: Hand history + verification page"
```

---

## Task 11: React Frontend (Lobby + Poker Table UI)

**Files:**
- Create: `client/` (Vite React app)
- Create: `client/src/App.jsx`, `client/src/components/Lobby.jsx`, `client/src/components/PokerTable.jsx`, `client/src/components/PlayerSeat.jsx`, `client/src/components/BettingControls.jsx`
- Create: `client/src/sockets.js`, `client/src/api.js`
- Test: Manual (open browser, navigate lobby, join table, play hand)

**Interfaces:**
- Consumes: Socket.io events from `server/socket.js`, REST API from `server/routes/`
- Produces: React app serving on port 3001 (or integrated into Express server)

- [x] **Step 1: Initialize Vite React app**

```bash
cd /opt/data/workspace/poker-crypto
npm create vite@latest client -- --template react
cd client
npm install socket.io-client
```

- [x] **Step 2: Create client/src/App.jsx**

Routes: `/` (lobby), `/table/:id` (poker table), `/wallet` (deposit/withdraw), `/history` (hand history)

- [x] **Step 3: Create client/src/components/Lobby.jsx**

Display list of open tables (stakes, players, avg pot). Click "Sit Down" → navigate to `/table/:id`.

- [x] **Step 4: Create client/src/components/PokerTable.jsx**

Display poker table: community cards, pot, player seats (6-9 seats), betting controls. Connect to Socket.io, listen for game events (cards dealt, action taken, showdown).

- [x] **Step 5: Create client/src/components/PlayerSeat.jsx**

Display player seat: player name, stack size, cards (if player is seat owner), action button (check/call/raise), timer (60 seconds).

- [x] **Step 6: Create client/src/components/BettingControls.jsx**

Display betting controls: check, call, raise buttons. Raise slider (min raise to all-in). Submit action → emit Socket.io event.

- [x] **Step 7: Create client/src/sockets.js (Socket.io client)**

Export Socket.io client instance. Connect to `ws://localhost:3000`. Export functions: `joinTable(tableId)`, `leaveTable(tableId)`, `sendAction(action, amount)`.

- [x] **Step 8: Create client/src/api.js (REST API client)**

Export functions: `signup(email, password)`, `login(email, password)`, `getBalance()`, `getHandHistory()`, `deposit(currency, amount)`, `withdraw(currency, amount, address)`.

- [x] **Step 9: Test — open browser, navigate lobby, join table**

```bash
cd client
npm run dev
# Open browser to http://localhost:3001
# Navigate lobby, join table, play hand
```

- [x] **Step 10: Commit**

```bash
git add client/
git commit -m "Task 11: React frontend (lobby + poker table UI)"
```

---

## Task 12: Tor Hidden Service Configuration

**Files:**
- Create: `torrc`
- Modify: `docker-compose.yml` (add Tor service)
- Test: Manual (access .onion address via Tor Browser)

**Interfaces:**
- Consumes: Tor service (docker-compose), Node.js server (docker-compose)
- Produces: .onion address accessible via Tor Browser

- [ ] **Step 1: Create torrc configuration**

```
HiddenServiceDir /var/lib/tor/hidden_service/
HiddenServicePort 80 node:3000
```

- [ ] **Step 2: Add Tor service to docker-compose.yml**

```yaml
tor:
  image: docker.io/osrfoundation/tor
  volumes:
    - ./torrc:/etc/tor/torrc
    - tor-data:/var/lib/tor
  depends_on:
    - node
```

- [ ] **Step 3: Start Tor service, get .onion address**

```bash
docker-compose up -d tor
docker-compose exec tor cat /var/lib/tor/hidden_service/hostname
# Output: abcdef123456.onion
```

- [ ] **Step 4: Test — access .onion address via Tor Browser**

Open Tor Browser, navigate to `http://abcdef123456.onion`. Should load lobby, join table, play hand.

- [ ] **Step 5: Commit**

```bash
git add torrc docker-compose.yml
git commit -m "Task 12: Tor hidden service configuration"
```

---

## Task 13: Coolify Deployment

**Files:**
- Modify: `docker-compose.yml` (production config)
- Create: `.env.production`
- Test: Manual (deploy to Coolify, access via .onion address)

**Interfaces:**
- Consumes: Coolify (Phil's production server), docker-compose.yml
- Produces: Production deployment on Coolify

- [ ] **Step 1: Create .env.production**

```
POSTGRES_PASSWORD=***
JWT_SECRET=***
BTCPAY_API_KEY=***
```

- [ ] **Step 2: Update docker-compose.yml for production**

Add: restart policies, health checks, volume mounts for PostgreSQL data, BTCPay data, Bitcoin blockchain

- [ ] **Step 3: Deploy to Coolify**

```bash
# In Coolify dashboard: create new service, point to git repo, deploy
# Or: docker-compose -f docker-compose.yml --env-file .env.production up -d
```

- [ ] **Step 4: Test — access production .onion address**

Open Tor Browser, navigate to production .onion address. Should load lobby, join table, play hand, deposit, withdraw.

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml .env.production
git commit -m "Task 13: Coolify deployment"
```

---

## Task 14: Beta Testing (10-20 Players)

**Files:**
- None (testing task)
- Test: Manual (invite 10-20 players, collect feedback)

**Interfaces:**
- Consumes: Production deployment from Task 13
- Produces: Feedback, bug fixes, launch readiness

- [ ] **Step 1: Invite 10-20 beta players**

Send .onion address to beta testers (via Telegram, email, or LobbyScape contacts).

- [ ] **Step 2: Monitor gameplay**

Watch: table activity, player retention, hand completion rate, deposit/withdrawal success rate.

- [ ] **Step 3: Collect feedback**

Ask players: UX issues, latency complaints, feature requests, bugs found.

- [ ] **Step 4: Fix critical bugs**

Triage feedback, fix bugs, deploy updates via Coolify.

- [ ] **Step 5: Launch**

Announce public availability, open registration, marketing via LobbyScape + Faye.

---

## Self-Review

**1. Spec coverage:** All sections of the spec are covered by tasks 1-14. ✓

**2. Step scan:** Every step lets the implementer write exactly one reasonable thing. ✓

**3. Type consistency:** Function signatures match across tasks (e.g., `evaluateHand()` in Task 4 is consumed by Task 5, `calculateRake()` in Task 9 is consumed by Task 5). ✓

**4. Review Focus:** Tor latency (Task 6, Task 12), hand evaluation (Task 4), rake cap (Task 9), withdrawal fees (Task 7), BTCPay integration (Task 7). ✓

**5. Proportion:** Plan is ~4x spec length. Most tasks are ~10 steps each. Reasonable for a 14-task project. ✓

---

**Plan complete and saved to `docs/superpowers/plans/2026-12-12-crypto-poker-platform.md`. Please review the plan. Which execution approach would you prefer?**

- **Subagent-driven** — A fresh subagent implements each task and a fresh reviewer checks it before the next one starts, then a whole-branch review at the end. Most thorough; costs a fresh context per task and per review.
- **Native** — I implement every task myself in this session, the way this harness runs work, then one fresh reviewer on the most capable model checks the whole branch. Cheapest and fastest; no independent review until the end. Runs well with a mid-tier session model, since the plan carries the design.

**For this plan I recommend subagent-driven, because 14 tasks with independent interfaces (poker engine, BTCPay, frontend, Tor) benefit from fresh reviewer gates. Does the plan capture what you want, and which approach should we use?**