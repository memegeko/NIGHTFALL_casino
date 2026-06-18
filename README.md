# Nightfall Casino

Nightfall Casino is a fake-credit casino simulator built with **Node.js**, **Express**, **Socket.IO**, **SQLite**, and **vanilla JavaScript**.

Important:

- No real gambling
- No real money
- No crypto
- No withdrawals or cashout
- Fake in-game credits only

## Overview

Nightfall Casino simulates a premium online casino experience with a dark cinematic visual style, multiplayer table rooms, solo instant games, user accounts, progression systems, and live fake-credit gameplay.

The project is designed as a full-stack web app with:

- a custom frontend built without frameworks
- a Node.js backend for routing, auth, and game logic
- realtime room updates through Socket.IO
- SQLite persistence for users, bets, rooms, and progression

## Tech Stack

- Frontend: HTML, CSS, vanilla JavaScript
- Backend: Node.js + Express
- Realtime: Socket.IO
- Database: SQLite
- Authentication: `express-session` + `bcryptjs`

## Feature Highlights

- User registration and login
- Fake-credit balances
- Dashboard, profile, and lobby browser
- Public rooms and private invite-code rooms
- Multiplayer table games
- Solo instant games
- Daily rewards and progression systems
- Dark premium Nightfall Casino interface

## Included Games

### Multiplayer / room-based

- Blackjack
- Roulette
- Baccarat
- Craps

### Solo / instant games

- Slots
- Video Poker
- Plinko
- Keno
- Mines
- Dice
- Crash
- Chicken

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Start the app

```bash
npm start
```

### 3. Open in browser

```text
http://localhost:3000
```

### Development mode

```bash
npm run dev
```

## Environment Setup

You can run the project with defaults, or copy `.env.example` to `.env` and customize the values.

Example local setup:

```bash
PORT=3000
HOST=127.0.0.1
NODE_ENV=development
BASE_URL=http://localhost:3000
SESSION_SECRET=change_me
TRUST_PROXY=false
SITE_ACCESS_PASSWORD=change_me
SITE_ACCESS_TTL_MS=43200000
ADMIN_PANEL_PASSWORD=change_me_admin
```

## Project Structure

```text
public/
  *.html
  css/
  js/
  help/

server/
  server.js
  config.js
  database/
  routes/
  sockets/
  utils/

audio/
textures and icons/
```

## Useful Scripts

```bash
npm start
npm run dev
```

## Database

- The SQLite database file is **not included** in this clean export.
- On first run, the app creates a fresh database at:

```text
server/database/nightfall.db
```

- Seed/demo data is created automatically by the startup scripts.

## Demo Accounts

- `houseguest` / `nightfall123`
- `pitboss` / `nightfall123`

## Repository Notes

This clean version intentionally excludes:

- `node_modules`
- local SQLite database files
- AMP-specific files and wrappers
- bundled portable runtime helpers

That keeps the repository smaller, cleaner, and easier to run with a standard Node.js setup.

## Disclaimer

Nightfall Casino is a fictional educational project. It is designed to simulate casino-style UX and game flow using fake in-game credits only.
