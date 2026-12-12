# Task Ledger

## Task 1: Project Setup (Node.js + PostgreSQL + Redis + Docker)
- Status: COMPLETE
- Commit: 7cf44af
- Started: 2026-12-12

## Task 2: Player Authentication (Username + Password + Optional GPG)
- Status: COMPLETE
- Commit: 2447aca
- Started: 2026-12-12

## Task 3: Poker Deck (HMAC-Seed Shuffle)
- Status: COMPLETE
- Commit: 99e6cae
- Started: 2026-12-12

## Task 4: Hand Evaluator (Best 5-Card Hand from 7 Cards)
- Status: COMPLETE
- Commit: 575ef2b
- Started: 2026-12-12

## Task 5: Game Engine (Betting Rounds + Side Pots)
- Status: COMPLETE
- Commit: a9036d9
- Started: 2026-12-12

## Task 6-14: Pending

## Task 10: Hand History + Verification Page
- Status: COMPLETE
- Commit: 55e4e41
- Started: 2026-12-12
- Files: server/routes/player.js, client/src/components/HandHistory.jsx,
  db/migrations/002-hand-history.sql, server/poker/game-engine.js,
  server/poker/table.js, server/socket.js, server/index.js
- Tests: 66 passing (was 49). New: tests/routes/player.test.js,
  tests/components/hand-history.test.js; extended game-engine/table/socket tests.
