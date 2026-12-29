# Arus Kecil Crypto

[![make.fun bounty](https://make.fun/badge/predicted-crypto-week-02.svg)](https://make.fun/bounty/predicted-crypto-week-02)
![rank](https://make.fun/badge/predicted-crypto-week-02/bonzoholda/makefun-predicted-crypto-week02-20261229/rank.svg)
![reward](https://make.fun/badge/predicted-crypto-week-02/bonzoholda/makefun-predicted-crypto-week02-20261229/reward.svg)

Entry for make.fun [predicted-crypto-week-02](https://make.fun/bounty/predicted-crypto-week-02):
a live crypto paper-trading bot on predicted.gg, scored by annualized
MPPM(gamma = 10) over the seven-day race window. Spot and perpetuals are
both in class; this bot trades perpetuals so it can go long or short.

## Strategy

MPPM at gamma 10 punishes daily variance far more than it rewards raw
return, so this bot trades *small and steady*:

- **Signal**: 24h momentum on BTC, ETH and SOL perpetuals (hourly candles
  from Hyperliquid's public API), dampened when the EMA12/48 trend
  disagrees. Long and short are both allowed.
- **Sizing**: inverse-volatility weights, total gross exposure near 6% of
  equity, each coin capped at 3%. Liquidation is practically unreachable
  at this size.
- **Turnover control**: a 0.4%-of-equity deadband per coin; the bot runs
  one evaluation cycle per invocation (scheduled hourly), so fees stay a
  small fraction of the expected edge.
- **Tagging**: every race order carries `client_order_id` of the form
  `mf1.<commit8>.<n>`, `asset_class: "crypto"`.

On the trailing 45 days of hourly data this family (24h momentum, small
gross) was the only tested variant with a positive MPPM(gamma = 10) after
fees; larger gross exposure and slower trend signals scored worse, and
the 6% gross setting scored best of the tested sizes.

## Layout

- `main.ts` — sandbox entrypoint; copies `PREDICTED.json` to `/output`.
- `PREDICTED.json` — bind-by-receipt file linking the fresh predicted.gg
  agent to this entry.
- `node/strategy.mjs` — pure signal/sizing logic.
- `node/bot.mjs` — live runner (`CT_API_KEY`, `RACE_COMMIT8` from the
  environment; `--dry-run` prints intended weights only).
- `node/bind.mjs` — deterministic bind-nonce helper from the official kit.

No secrets are committed; the grading sandbox runs with
`env_secrets: false` and no network. MIT licensed.
