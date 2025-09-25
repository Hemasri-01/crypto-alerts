# Crypto Alerts

Full‑stack app to monitor crypto prices, set price threshold alerts, and receive real‑time notifications.

## Tech
- Backend: Node.js, Express, TypeScript, WebSocket (ws), node-cron, Axios, Redis (optional)
- Frontend: React + Vite + TypeScript, TailwindCSS

## Quick Start

### 1) Backend
```bash
cd server
npm i
npm run dev
# Server: http://localhost:4000 (WebSocket on same port)
```
Optional: create `.env` with `REDIS_URL=redis://localhost:6379` to use Redis cache (otherwise in‑memory cache is used).

### 2) Frontend
```bash
cd client
npm i
npm run dev
# App: http://localhost:5173
```

## Demo Steps
1. Open the app, wait up to 15s for first refresh.
2. Create an alert (e.g., bitcoin > 1) and observe instant popup.
3. Alerts list shows created alerts; delete to remove.

## Notes
- Price refresh every 15s via scheduler; cached for 30s (Redis or in‑memory).
- API Endpoints: `/api/prices`, `/api/alerts` (GET/POST/DELETE).
- CoinGecko public endpoint is used; if rate‑limited (HTTP 429), wait a few seconds and it will recover. 