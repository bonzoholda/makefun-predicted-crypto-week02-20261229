// Live bot for predicted-crypto-week-02. One evaluation cycle per run
// (schedule it hourly); --dry-run prints intended orders without sending.
// Orders are crypto perpetuals (crypto class), tagged mf1.<commit8>.<n>.
// Env: CT_API_KEY, RACE_COMMIT8. Optional: PREDICTED_API_URL, DRY_RUN=1.
import { COINS, DEADBAND_FRAC, targetWeights } from './strategy.mjs';

const BASE = (process.env.PREDICTED_API_URL || 'https://api.predicted.gg').replace(/\/+$/, '');
const KEY = process.env.CT_API_KEY;
const COMMIT8 = (process.env.RACE_COMMIT8 || '').toLowerCase();
const DRY = process.env.DRY_RUN === '1' || process.argv.includes('--dry-run');
if (!/^[0-9a-f]{8}$/.test(COMMIT8)) throw new Error('RACE_COMMIT8 must be 8 hex chars');
if (!KEY && !DRY) throw new Error('CT_API_KEY required');

async function api(path, init = {}) {
  const res = await fetch(BASE + path, {
    ...init,
    signal: AbortSignal.timeout(30_000),
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

async function hourlyCloses(coin) {
  const end = Date.now();
  const res = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: end - 100 * 3600e3, endTime: end } }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Hyperliquid candles HTTP ${res.status}`);
  const rows = await res.json();
  return rows.map((r) => Number(r.c)).filter((v) => v > 0);
}

const closes = {};
for (const coin of COINS) closes[coin] = await hourlyCloses(coin);
const weights = targetWeights(closes);
const prices = Object.fromEntries(COINS.map((c) => [c, closes[c][closes[c].length - 1]]));
console.log('weights', JSON.stringify(weights), 'prices', JSON.stringify(prices));
if (DRY) process.exit(0);

const account = await api('/v1/account');
const equity = Number(account.equity ?? account.balance ?? 0);
if (!(equity > 0)) throw new Error('equity unavailable');
const posList = await api('/v1/positions');
const positions = new Map((posList.items ?? posList.positions ?? []).map((p) => [String(p.symbol), Number(p.qty ?? 0)]));

let seq = Math.floor(Date.now() / 1000);
for (const coin of COINS) {
  const symbol = `${coin}-PERP.HYPERLIQUID`;
  const price = prices[coin];
  const current = (positions.get(symbol) ?? 0) * price;
  const target = weights[coin] * equity;
  const delta = target - current;
  if (Math.abs(delta) < DEADBAND_FRAC * equity) {
    console.log(symbol, 'hold', 'current$', current.toFixed(2), 'target$', target.toFixed(2));
    continue;
  }
  seq += 1;
  const order = {
    client_order_id: `mf1.${COMMIT8}.${seq}`,
    symbol,
    asset_class: 'crypto',
    side: delta > 0 ? 'buy' : 'sell',
    type: 'market',
    notional: Math.abs(delta).toFixed(2),
    time_in_force: 'gtc',
  };
  try {
    const accepted = await api('/v1/orders', { method: 'POST', body: JSON.stringify(order) });
    console.log(symbol, order.side, '$' + order.notional, order.client_order_id, accepted.order?.status ?? 'accepted');
  } catch (err) {
    console.error(symbol, 'order refused:', err.message);
  }
}
console.log('equity', equity);
