import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';

type Prices = Record<string, number>;

type Alert = { id: string; symbol: string; operator: '>' | '<'; price: number };

const API_BASE = 'http://localhost:4000';

function useSocket(onMessage: (data: any) => void) {
	const wsRef = useRef<WebSocket | null>(null);
	useEffect(() => {
		const ws = new WebSocket('ws://localhost:4000');
		wsRef.current = ws;
		ws.onmessage = (evt) => {
			try { onMessage(JSON.parse(evt.data)); } catch {}
		};
		return () => ws.close();
	}, [onMessage]);
	return wsRef.current;
}

export default function App() {
	const [prices, setPrices] = useState<Prices>({});
	const [alerts, setAlerts] = useState<Alert[]>([]);
	const [form, setForm] = useState({ symbol: 'bitcoin', operator: '>' as '>' | '<', price: 50000 });

	useEffect(() => {
		axios.get(`${API_BASE}/api/prices`).then((r) => setPrices(r.data.prices));
		axios.get(`${API_BASE}/api/alerts`).then((r) => setAlerts(r.data));
	}, []);

	useSocket((msg) => {
		if (msg.type === 'prices') setPrices(msg.data);
		if (msg.type === 'alert') {
			alert(`ALERT: ${msg.alert.symbol} ${msg.alert.operator} ${msg.alert.price} (now ${msg.current})`);
		}
	});

	const symbols = useMemo(() => Object.keys(prices), [prices]);

	async function addAlert(e: React.FormEvent) {
		e.preventDefault();
		const { data } = await axios.post(`${API_BASE}/api/alerts`, form);
		setAlerts((a) => [...a, data]);
	}
	async function removeAlert(id: string) {
		await axios.delete(`${API_BASE}/api/alerts/${id}`);
		setAlerts((a) => a.filter((x) => x.id !== id));
	}

	return (
		<div className="min-h-screen bg-gray-50 p-6 text-gray-900">
			<h1 className="text-2xl font-semibold mb-4">Crypto Prices</h1>
			<div className="grid md:grid-cols-2 gap-6">
				<div className="bg-white rounded-xl shadow p-4">
					<h2 className="font-medium mb-2">Live Prices (USD)</h2>
					<ul className="space-y-2">
						{symbols.map((s) => (
							<li key={s} className="flex justify-between border-b pb-1">
								<span className="capitalize">{s}</span>
								<span className="font-mono">${prices[s]?.toLocaleString()}</span>
							</li>
						))}
					</ul>
				</div>
				<div className="bg-white rounded-xl shadow p-4">
					<h2 className="font-medium mb-2">Create Alert</h2>
					<form onSubmit={addAlert} className="space-y-3">
						<div className="grid grid-cols-3 gap-2">
							<select className="border p-2 rounded" value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value as any })}>
								{['bitcoin','ethereum','solana'].map((s) => (
									<option key={s} value={s}>{s}</option>
								))}
							</select>
							<select className="border p-2 rounded" value={form.operator} onChange={(e) => setForm({ ...form, operator: e.target.value as any })}>
								<option value=">">&gt;</option>
								<option value="<">&lt;</option>
							</select>
							<input className="border p-2 rounded" type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
						</div>
						<button className="bg-blue-600 text-white px-4 py-2 rounded">Add Alert</button>
					</form>
					<h3 className="font-medium mt-4 mb-2">Active Alerts</h3>
					<ul className="space-y-2">
						{alerts.map((a) => (
							<li key={a.id} className="flex justify-between items-center border p-2 rounded">
								<span>{a.symbol} {a.operator} {a.price}</span>
								<button onClick={() => removeAlert(a.id)} className="text-sm text-red-600">Delete</button>
							</li>
						))}
					</ul>
				</div>
			</div>
		</div>
	);
} 