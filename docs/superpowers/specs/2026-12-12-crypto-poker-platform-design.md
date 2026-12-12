# Crypto Poker Platform Design

**Date:** 2026-12-12  
**Status:** Draft for review  
**Author:** Hermes Agent (brainstorming with Phil Salzman)

---

## Intent and Why

Build an online poker platform where players bet real money using Bitcoin and other crypto currencies. The platform should serve both crypto-natives who want provably fair hands and poker players new to crypto who want simplicity.

**Success looks like:**
- Players can deposit, play poker, and withdraw using Bitcoin or stablecoins
- The platform feels professional (not a crypto demo, not a poker clone)
- Hands can be verified on-chain (for players who care)
- Simple enough that someone who's never used a crypto wallet can play within 5 minutes

---

## Goals

1. **Real-money poker** — Texas Hold'em cash games with crypto betting
2. **Crypto deposits/withdrawals** — Bitcoin + stablecoins (USDT, USDC)
3. **Fast onboarding** — email/password signup OR wallet connect (both paths)
4. **Provably fair** — players can verify hand results using blockchain data
5. **Mobile-responsive web app** — works on desktop and phone browsers
6. **Monetization** — rake on pots (2-5%), tournament entry fees

---

## Non-Goals

- **Multi-table tournaments (MTTs)** — start with cash games only, add tournaments later
- **Omaha / draw poker** — Texas Hold'em only for MVP
- **Native mobile apps** — responsive web only (PWA later if needed)
- **Social features** — no chat, no friends list, no leaderboard in MVP
- **Fiat payments** — crypto only (no credit cards, no bank transfer)

---

## Anti-Goals

- **Not a casino** — poker only, no slots/blackjack/baccarat
- **Not a crypto exchange** — no trading, just deposits and withdrawals
- **Not a VPN-dependent site** — works from anywhere without geo-blocking

---

## Constraints

- **Platform:** Tor-only hidden service (no clearnet domain) — privacy-focused, accessible worldwide
- **Latency:** Tor adds 200-800ms per hop; action timers set to 60 seconds (not 30) to account for slow connections
- **Node.js server:** Dedicated server (VPS or Coolify), NOT Cloudflare Workers (WebSocket + Redis + poker library)
- **Bitcoin:** Self-hosted Bitcoin node on same server (localhost RPC, no external calls)
- **BTCPay Server:** Self-hosted on same server (accessible via localhost, no Tor routing needed for API)
- **Stablecoin:** USDT only for MVP (USDC can be added later via BTCPay plugin)
- **Database:** PostgreSQL (player accounts, hand history, wallet balances)
- **Cache/PubSub:** Redis (in-memory game state, Socket.io pub/sub)
- **Real-time:** Socket.io for WebSocket connections (latency-tolerant, 60-second timers)
- **Deployment:** Coolify on Phil's production server (torrc configured for hidden service)

---

## Approaches Considered

### Approach A: Cloudflare Workers + D1 (Phil's existing stack)

**Pros:**
- Already deployed (Phil runs Workers + D1 for 15+ projects)
- Cheap ($5/month for Workers Paid plan)
- Edge-deployed globally (fast for players anywhere)
- D1 database for user accounts + hand history
- WebSocket support via Durable Objects

**Cons:**
- D1 has limitations (SQLite, 10GB per DB, no foreign keys)
- WebSocket state management is more complex (Durable Objects)
- Bitcoin RPC calls might be slow from Workers (latency to node)

**Verdict:** Viable if we accept D1 limitations. Best for quick launch on existing infra.

---

### Approach B: Dedicated Node.js Server (VPS or Coolify)

**Pros:**
- Full control over database (PostgreSQL, Redis)
- Faster Bitcoin RPC (co-located node or cached API)
- Simpler WebSocket state management (in-memory or Redis pub/sub)
- Mature poker libraries available (poker.js, node-poker)

**Cons:**
- New deployment (separate from Phil's Workers stack)
- Higher cost (VPS $20-50/month, or Coolify on existing server)
- Need to manage scaling (not edge-deployed)

**Verdict:** More flexible long-term, but slower to launch. Best if we expect >100 concurrent players.

---

### Approach C: Hybrid (Workers frontend + Node.js game server)

**Pros:**
- Workers handle static assets + user accounts (D1)
- Node.js server handles real-time gameplay (WebSocket + Redis)
- Best of both: cheap edge deployment + robust game logic

**Cons:**
- Two deployments to manage
- More complex architecture (auth flow between services)

**Verdict:** Overkill for MVP. Consider later if concurrency grows.

---

## The Approach (Recommended)

**Approach B: Dedicated Node.js Server (Tor-only hidden service)**

**Why:**
- Poker is latency-sensitive (players expect instant card deals, action timers)
- We need robust game state management (PostgreSQL + Redis pub/sub)
- BTCPay Server or Bitcoin RPC calls benefit from server proximity
- Node.js has mature poker libraries (saves weeks of work)
- PostgreSQL handles hand history + player stats better than D1
- Phil's Coolify deployment makes this a 1-hour setup, not a 1-day setup
- Tor-only distribution: privacy-focused players, no geo-blocking, accessible worldwide

**Tor Architecture:**
- **Hidden service** — server gets .onion address via torrc (no DNS, no clearnet exposure)
- **Bitcoin node** — self-hosted on same server, accessible via localhost RPC (fast, no external calls)
- **BTCPay Server** — self-hosted on same server, accessible via localhost (no Tor routing for API calls)
- **WebSocket latency** — 60-second action timers (not 30) to account for Tor's 200-800ms per hop
- **Reconnection handling** — players drop occasionally via Tor; Socket.io handles reconnection gracefully

**Tech Stack:**
- **Backend:** Node.js + Express + Socket.io (real-time poker sessions)
- **Frontend:** React + Vite (mobile-responsive poker table UI, Tor Browser compatible)
- **Database:** PostgreSQL (player accounts, hand history, wallet balances)
- **Cache/PubSub:** Redis (in-memory game state, WebSocket pub/sub)
- **Crypto:** Self-hosted Bitcoin node + BTCPay Server (both on same server, localhost access)
- **Deployment:** Coolify on Phil's production server + torrc for hidden service

**Trade-offs:**
- **Slower to launch** than Workers approach (2-3 days vs 1 day for setup)
- **Higher cost** ($20-50/month VPS vs $5/month Workers)
- **Better for scale** (can handle 500+ concurrent players)
- **Tor-only** means players need Tor Browser (or configured Tor) to access

---

## How It Gets Built

### Core Architecture

**Player Accounts:**
- Email/password signup (with optional wallet connect later)
- Profile stores: email, hashed password, balance (BTC + USDT), referral code
- Session management: JWT tokens

**Wallet Integration:**
- **Self-hosted Bitcoin node** on same server (localhost RPC, fast, no external API calls)
- **BTCPay Server** also on same server (accessible via localhost, no Tor routing needed)
- BTCPay generates Bitcoin addresses per player
- Deposits: player sends BTC to their address, we credit balance after 1 confirmation
- Withdrawals: player requests withdrawal, we send from hot wallet (minus fee)
- **USDT only** for MVP (USDC can be added later via BTCPay plugin if needed)
- Balances stored in PostgreSQL (BTC amount in satoshis, USDT in decimal)

**Poker Game Logic:**
- Texas Hold'em engine (Node.js library or custom)
- Hand evaluation: best 5-card hand from 7 cards
- Betting rounds: preflop, flop, turn, river
- Side pots for all-in situations
- Hand history saved to PostgreSQL (JSON format)

**Real-time Sessions:**
- Socket.io for WebSocket connections (latency-tolerant for Tor)
- Each table is a room with 2-9 players
- Game state managed in Redis (for crash recovery)
- Players see: cards, pot size, betting action, opponent stacks
- Action timer: **60 seconds** per decision (accounts for Tor latency), auto-check/fold on timeout
- Reconnection handling: Socket.io reconnects gracefully, Redis restores game state

**Provably Fair Verification:**
- **HMAC-seed deterministic shuffle** (not classic commit-reveal)
- Server generates seed at hand start (hashed, shown to player immediately)
- Client seed optional (player can provide entropy via browser)
- Card shuffle: `HMAC(server_seed, client_seed, nonce)` → deterministic permutation of 52-card deck
- Player can verify: recompute shuffle from seeds + nonce, confirm deck order
- Hand history includes: server_seed (hash), client_seed (if provided), nonce, final deck order
- Verification page: player enters hand ID, sees seeds + shuffle algorithm output

**Why HMAC over classic commit-reveal:**
- Classic commit-reveal requires two rounds (commit hash, then reveal) — slow for Tor
- HMAC-seed is instant: server shows hash at hand start, reveals seed at hand end
- Player verifies by recomputing HMAC with revealed seed — same security, better UX for Tor latency

**Monetization:**
- Cash games: 3% rake on pots (capped at **$2 USD equivalent**)
- **BTC/USD price source:** CoinGecko API (free tier, cached for 5 minutes, no API key needed)
- **Rake cap math:** At 3%, the cap binds at $66.67 pot size. For 0.5/1 blinds that's ~67 BB; for 5/10 blinds it's ~6.7 BB (cap almost always applies at higher stakes)
- **No tournament rake** (free-to-play tournaments later)
- **Withdrawal fees:**
  - BTC: 0.0001 BTC (covers BTCPay transaction cost)
  - USDT: 1.00 USDT (covers Polygon/Ethereum gas, configurable)

---

## User Experience

### Signup Flow

1. Player lands on homepage → sees "Sign Up" button
2. Enter **username** + password → account created
3. Optional: provide email (for hand history notifications, password reset)
4. Optional: upload GPG public key (for GPG key login)
5. Default: platform generates wallet address for them
6. Player lands in lobby (list of open tables)

### Login Flow

**Standard login (username + password):**
1. Enter username + password
2. Platform validates, returns JWT token
3. Player logged in

**GPG key login (optional):**
1. Click "Login with GPG" button
2. Platform generates challenge (random string + timestamp)
3. Player signs challenge with GPG private key
4. Platform verifies signature against stored GPG public key
5. If valid, player logged in (no password needed)

**Password reset:**
- If email provided: reset link sent to email
- If no email: support provides manual reset via .onion contact

### Deposit Flow

1. Click "Deposit" in sidebar
2. Choose currency: BTC or USDT
3. Copy Bitcoin address OR scan QR code (BTCPay generates address)
4. Send funds from external wallet (or BTCPay wallet if player has one)
5. Platform credits balance after 1 confirmation (~10 minutes for BTC, ~2 minutes for USDT on Polygon)
6. Balance updates in real-time

### Play Poker

1. Browse open tables in lobby (show: stakes, players, avg pot)
2. Click "Sit Down" at a table
3. WebSocket connection established → join table
4. See: your cards, community cards, pot, opponent stacks
5. Betting controls: Check, Call, Raise (slider for amount)
6. Action timer counts down (30 seconds)
7. Hand plays out → showdown → winner gets pot (minus rake)
8. Hand history saved (viewable in player profile)

### Withdrawal Flow

1. Click "Withdraw" in sidebar
2. Enter amount + destination address (or saved address)
3. Choose currency: BTC or USDT
4. Platform deducts withdrawal fee (0.0001 BTC or 1.00 USDT)
5. Transaction sent from hot wallet via BTCPay
6. Player receives funds (BTC: ~10-60 min confirmation; USDT: ~2 min on Polygon)

---

## What's Left to the Builder

**Decisions the builder makes:**
- Which poker library to use (poker.js vs custom implementation)
- PostgreSQL schema design (exact table structure)
- Redis key structure for game state
- Socket.io event naming and payload structure
- React component hierarchy (PokerTable, PlayerSeat, BettingControls)
- BTCPay Server configuration (webhook handling, address generation)
- Error handling strategy (WebSocket reconnection, game state recovery)
- Testing approach (unit tests for hand evaluation, integration tests for WebSocket flows)
- CoinGecko API integration details (caching strategy, rate limiting)

**Decisions Phil makes (already made above):**
- **Approach B** (dedicated Node.js server, Tor-only hidden service)
- **Tor-only distribution** (no clearnet domain, .onion address only)
- **60-second action timers** (accounts for Tor latency)
- **Self-hosted Bitcoin node + BTCPay Server** on same server (localhost access)
- **Texas Hold'em only** (no Omaha, no draw)
- **Cash games only** (no tournaments in MVP)
- **BTC + USDT support** (USDT only stablecoin for MVP, no other altcoins)
- **3% rake capped at $2 USD** (CoinGecko for BTC/USD price)
- **Withdrawal fees:** 0.0001 BTC, 1.00 USDT
- **Provably fair via HMAC-seed** deterministic shuffle (not classic commit-reveal)

---

## Next Steps

1. **Phil approves this design** → write implementation plan
2. **Implementation plan created** → 15-20 tasks, each with test + code
3. **Execute plan** → TDD, task-by-task, using superpowers:executing-plans or subagent-driven-development
4. **Deploy to Coolify** → production server, domain TBD (poker.phil.com? cryptopoker.com?)
5. **Beta test** → 10-20 players, hand history verification, feedback
6. **Launch** → public availability, marketing via LobbyScape + Faye

---

### 1. USDC vs USDT — **Resolved: USDT only for MVP**

**Decision:** USDT only for MVP. USDC can be added later via BTCPay plugin if needed.

**Why:** BTCPay's native USDT support is simpler. One stablecoin rail means simpler deposit/withdrawal UI and less infrastructure complexity.

---

### 2. "Commit-reveal" vs "HMAC seed scheme" — **Resolved: HMAC-seed deterministic shuffle**

**Decision:** HMAC-seed deterministic shuffle (not classic commit-reveal).

**Why:** Classic commit-reveal requires two rounds (commit hash, then reveal) — slow for Tor. HMAC-seed is instant: server shows hash at hand start, reveals seed at hand end. Player verifies by recomputing HMAC with revealed seed. Same security, better UX for Tor latency.

---

### 3. BTC/USD price source for rake cap — **Resolved: CoinGecko API**

**Decision:** CoinGecko API (free tier, cached for 5 minutes, no API key needed).

**Why:** Free tier is sufficient (30 calls/minute, we need 1 every 5 minutes). No API key means no registration. Cached responses reduce API calls to near-zero.

**Rake cap math:** At 3%, the cap binds at $66.67 pot size. For 0.5/1 blinds that's ~67 BB; for 5/10 blinds it's ~6.7 BB (cap almost always applies at higher stakes).

---

### 4. USDT withdrawal fee — **Resolved: 1.00 USDT**

**Decision:** 1.00 USDT withdrawal fee (covers Polygon/Ethereum gas, configurable).

**Why:** USDT on Polygon costs ~$0.01-0.10 in gas. $1.00 fee covers spikes and provides margin. Configurable in case fees change.

---

### 5. Username + password vs email — **Resolved: Username primary, email optional**

**Decision:** Username + password is the primary login. Email is optional (for notifications, password reset). GPG key login is optional (for players who want key-based auth).

**Why:** Tor users value privacy and minimal data collection. Username is enough. Email is nice-to-have but not required. GPG login appeals to privacy-focused players who already use GPG.

---

### 6. GPG key login — **Resolved: Optional challenge-response**

**Decision:** Players can upload GPG public key at signup or in profile. Login with GPG: platform generates challenge (random string + timestamp), player signs with private key, platform verifies signature.

**Why:** Challenge-response is standard GPG auth (like SSH keys). No password needed. Works well for Tor users who already manage GPG keys.

---

## Builder Check Summary

**Sections clear enough to build from:**
- Intent / Goals / Non-Goals / Anti-Goals
- Approaches Considered (A/B/C) + Recommended (B)
- Core Architecture — player accounts, wallet integration, poker logic, real-time sessions, monetization
- User Experience flows (signup, deposit, play, withdrawal)
- What's Left to the Builder — 9 items explicitly delegated
- Next Steps — clear 6-step path to launch

**Gaps resolved:**
1. ✅ USDC vs USDT → USDT only for MVP
2. ✅ Commit-reveal vs HMAC → HMAC-seed deterministic shuffle
3. ✅ Rake cap currency → CoinGecko API, cap at $66.67 pot
4. ✅ USDT withdrawal fee → 1.00 USDT
5. ✅ Username vs email → Username primary, email optional
6. ✅ GPG key login → Optional challenge-response auth

**Tor integration added:**
- Tor-only hidden service (no clearnet domain)
- 60-second action timers (latency-tolerant)
- Self-hosted Bitcoin node + BTCPay on same server (localhost access)
- Reconnection handling for Tor drops

---

---

## Open Questions (Non-Blocking)

These can be answered during implementation:

1. **Domain name?** — Tor-only (.onion address), but what's the hidden service name? (e.g., `cryptopoker.onion`, `poker.onion`)
2. **BTCPay Server** — self-host on Phil's server (recommended), or BTCPay Server Cloud?
3. **Initial stakes** — what blind levels? (0.5/1, 1/2, 2/4, 5/10?)
4. **Hand speed** — auto-muck, show one card, or show all at showdown?
5. **Player stats** — show VPIP, PFR, AF in player profile? (nice-to-have)
6. **Tor Browser compatibility** — any features that break in Tor Browser? (JavaScript strictness, cookie handling)

---

**Design doc complete. Ready for Phil's approval before writing the implementation plan.**