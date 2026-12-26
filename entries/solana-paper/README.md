# Solana 1H bar paper-trading bot

Deterministic long-only rotation bot for the `agent-fun/bars-replay/v1`
protocol (entrypoint: `main.py`, Python standard library only, no network).

Every 18 tradable hourly bars it scores each symbol by a weighted blend of
trailing 3/6/12/24-bar returns, holds the top 5 with a positive score at a
target weight of 0.16 + 0.4 * score (capped at the 25% per-symbol cap, 98%
total), and holds cash when nothing scores positive. An 18-bar cycle cuts
scheduled turnover by a third versus a 12-bar cycle, and
entry/exit hysteresis (a held symbol is kept while its score stays above
-0.5%) stops sell-and-rebuy churn around a zero score. A 3%-of-equity deadband
keeps turnover (and its fees/slippage/pool impact) low; sells are sent before
the buys their proceeds fund. A late, small guardrail trade ensures the
minimum-trades requirement is met even in a flat window.
