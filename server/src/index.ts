import express from 'express';
import cors from 'cors';
import http from 'http';
import { WebSocketServer } from 'ws';
import axios from 'axios';
import cron from 'node-cron';
import dotenv from 'dotenv';
import { createClient } from 'redis';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Simple alert model in-memory for demo
interface PriceAlert {
	id: string;
	symbol: string;
	operator: '>' | '<';
	price: number;
}

const alerts: PriceAlert[] = [];

// Cache abstraction supports Redis or in-memory
const useRedis = !!process.env.REDIS_URL;
let redisClient: ReturnType<typeof createClient> | null = null;
const memoryCache = new Map<string, any>();

async function getCache(key: string) {
	if (useRedis) {
		if (!redisClient) return null;
		const val = await redisClient.get(key);
		return val ? JSON.parse(val) : null;
	}
	return memoryCache.get(key) ?? null;
}

async function setCache(key: string, value: any, ttlSeconds = 60) {
	if (useRedis) {
		if (!redisClient) return;
		await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
		return;
	}
	memoryCache.set(key, value);
	setTimeout(() => memoryCache.delete(key), ttlSeconds * 1000).unref();
}

async function initRedis() {
	if (!useRedis) return;
	redisClient = createClient({ url: process.env.REDIS_URL });
	redisClient.on('error', (err) => console.error('Redis error', err));
	await redisClient.connect();
}

// Fetch prices from CoinGecko (public no-key endpoint for speed)
async function fetchPrices(symbols: string[]): Promise<Record<string, number>> {
	const ids = symbols.join(',');
	const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`;
	const { data } = await axios.get(url, { timeout: 10000 });
	const result: Record<string, number> = {};
	for (const key of Object.keys(data)) {
		result[key] = data[key].usd;
	}
	return result;
}

const DEFAULT_SYMBOLS = ['bitcoin', 'ethereum', 'solana'];

async function refreshAndBroadcast() {
	try {
		const prices = await fetchPrices(DEFAULT_SYMBOLS);
		await setCache('prices', { ts: Date.now(), prices }, 30);
		// Check alerts
		for (const alert of [...alerts]) {
			const current = prices[alert.symbol];
			if (current == null) continue;
			const condition = alert.operator === '>' ? current > alert.price : current < alert.price;
			if (condition) {
				const payload = { type: 'alert', alert, current };
				wss.clients.forEach((ws) => {
					try { ws.send(JSON.stringify(payload)); } catch {}
				});
			}
		}
		// Broadcast price update
		const payload = { type: 'prices', data: prices };
		wss.clients.forEach((ws) => {
			try { ws.send(JSON.stringify(payload)); } catch {}
		});
	} catch (e) {
		console.error('refresh error', e);
	}
}

// schedule every 15s
cron.schedule('*/15 * * * * *', refreshAndBroadcast);

app.get('/api/prices', async (_req, res) => {
	const cached = await getCache('prices');
	if (cached) return res.json(cached);
	const prices = await fetchPrices(DEFAULT_SYMBOLS);
	await setCache('prices', { ts: Date.now(), prices }, 30);
	res.json({ ts: Date.now(), prices });
});

app.get('/api/alerts', (_req, res) => {
	res.json(alerts);
});

app.post('/api/alerts', (req, res) => {
	const { symbol, operator, price } = req.body || {};
	if (!symbol || !['>', '<'].includes(operator) || typeof price !== 'number') {
		return res.status(400).json({ message: 'Invalid payload' });
	}
	const alert: PriceAlert = { id: Math.random().toString(36).slice(2), symbol, operator, price };
	alerts.push(alert);
	res.status(201).json(alert);
});

app.delete('/api/alerts/:id', (req, res) => {
	const { id } = req.params;
	const idx = alerts.findIndex((a) => a.id === id);
	if (idx === -1) return res.sendStatus(404);
	alerts.splice(idx, 1);
	res.sendStatus(204);
});

wss.on('connection', (ws) => {
	ws.send(JSON.stringify({ type: 'hello', message: 'connected' }));
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

(async () => {
	await initRedis();
	server.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
	// trigger initial fetch quickly
	refreshAndBroadcast();
})(); 