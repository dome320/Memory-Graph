# Memory Graph

Turn messy human memories (text and/or photos) into a growing knowledge graph of people, places, objects, and topics.

## Stack

- **Client:** React + Vite + TypeScript
- **Server:** Node + Express + TypeScript
- **Database:** PostgreSQL (Docker Compose)
- **AI:** Google Gemini Flash (structured JSON extraction)
- **Graph UI:** React Flow

## Prerequisites

- Node.js 20+
- Docker Desktop (for Postgres)

## Setup

```bash
# Install dependencies (from repo root)
npm install

# Copy env (optional — server/.env is already set for local Docker defaults)
cp server/.env.example server/.env
# Set GEMINI_API_KEY in server/.env (required for real extraction)
# Optional: GEMINI_MODEL (default gemini-flash-latest), EXTRACTOR=fake

# Start Postgres (host port 5434 — avoids clashing with other local Postgres instances)
# Requires Docker Desktop to be running
docker compose up -d

# Apply schema migrations
npm run db:migrate
```

## Run

```bash
# Starts API (http://localhost:3001) and Vite (http://localhost:5173)
npm run dev
```

Health check: [http://localhost:3001/api/health](http://localhost:3001/api/health)

## Sample memories checklist

The brief’s three text samples are the acceptance path. Use either the UI buttons (**Sample 1 / 2 / 3**) or the suite script.

### Automated suite (resets the graph DB)

```bash
# Real Gemini extraction (needs GEMINI_API_KEY)
npm run db:sample-suite

# Offline / deterministic extractor
npm run db:sample-suite -w server -- --fake
```

Expected:

1. After samples 1 + 2: **one** Mom person (`my mom` / `She` / `Mom` merge); ideally **one** camera/Pentax object
2. After sample 3: **Daniel** is a new person; Mom stays a single node
3. No crashes; `GET /api/graph` returns the unified graph

### Manual UI checklist

1. Start `npm run dev` and open http://localhost:5173
2. Prefer a clean DB (`npm run db:sample-suite -- --fake` then refresh, or re-run suite with Gemini)
3. Click **Sample 1** → **Add to graph** — see Mom, Cranbrook, camera, Detroit
4. Click **Sample 2** → **Add to graph** — Mom unchanged (one node); Pentax merges into camera; Lake Michigan appears
5. Click **Sample 3** → **Add to graph** — Daniel appears; Mom still one node
6. Optional: attach a photo (± text) — image is stored and sent to Gemini; evidence panel shows a thumbnail

## Other scripts

```bash
npm run db:smoke           # insert/rollback connectivity check
npm run test               # entity-resolution unit tests
```

## Project layout

```
client/                  # React UI
server/
  db/migrations/         # SQL migrations
  src/ai/                # Gemini extractor (+ fake fallback)
  src/db/                # Typed Postgres access layer
  src/resolve/           # Entity resolution helpers
  src/services/          # Ingest orchestration
  src/routes/            # HTTP routes
  src/scripts/           # migrate, smoke, sample suite
  src/samples.ts         # brief sample memory texts
docker-compose.yml
```

## Status

Phase 9 complete: photo ± text upload with multimodal Gemini extraction.
