// Arus Kecil Crypto: tiny, diversified 24h momentum for MPPM(gamma=10).
// The score punishes daily variance hard, so gross exposure stays near 6% of
// equity, each coin is capped, sizing is inverse-volatility, and a deadband
// keeps turnover (and fees) low. Long and short are both allowed.

export const COINS = ['BTC', 'ETH', 'SOL'];
export const GROSS_FRAC = 0.06; // total |notional| target, fraction of equity
export const PER_COIN_CAP = 0.03;
export const DEADBAND_FRAC = 0.004; // ignore deltas below 0.4% of equity

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const stdev = (xs) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

function ema(xs, n) {
  const k = 2 / (n + 1);
  let e = xs[0];
  for (const x of xs) e = x * k + e * (1 - k);
  return e;
}

/**
 * closesByCoin: { BTC: number[], ... } hourly closes, oldest first, >= 73 bars.
 * Returns { BTC: weight, ... } signed fractions of equity.
 */
export function targetWeights(closesByCoin) {
  const raw = {};
  for (const coin of COINS) {
    const x = closesByCoin[coin];
    if (!x || x.length < 73) { raw[coin] = 0; continue; }
    const last = x[x.length - 1];
    const mom24 = last / x[x.length - 25] - 1;
    const trend = (ema(x.slice(-72), 12) - ema(x.slice(-72), 48)) / ema(x.slice(-72), 48);
    // 24h momentum is the primary signal (best of the tested family on the
    // trailing 45 days); EMA trend only confirms or dampens it.
    let signal = Math.tanh(mom24 / 0.03);
    signal *= Math.sign(signal) === Math.sign(trend) ? 1 : 0.45;
    const rets = [];
    for (let i = x.length - 24; i < x.length; i++) rets.push(Math.log(x[i] / x[i - 1]));
    const dailyVol = Math.max(stdev(rets) * Math.sqrt(24), 0.01);
    raw[coin] = signal / dailyVol;
  }
  const denom = COINS.reduce((a, c) => a + Math.abs(raw[c]), 0);
  const weights = {};
  for (const coin of COINS) {
    const w = denom > 0 ? (GROSS_FRAC * raw[coin]) / denom : 0;
    weights[coin] = Math.max(-PER_COIN_CAP, Math.min(PER_COIN_CAP, w));
  }
  return weights;
}
