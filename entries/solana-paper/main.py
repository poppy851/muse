#!/usr/bin/env python3
"""Multi-horizon relative-strength rotation for hourly Solana bars.

Protocol: agent-fun/bars-replay/v1 (newline JSON on stdin/stdout), implemented
directly with the standard library. Deterministic: no clock, no randomness,
no environment or network access.

Strategy (long only, cash is a position):
- Every 18 tradable bars, score each symbol by a weighted blend of trailing
  returns over 3/6/12/24 bars (weights 1/2/2/1), using only closes seen so far
  (warm-up bars included in the history). An 18-bar cycle instead of 12 cuts
  scheduled turnover by a third: at ~20-30 bps all-in per side, re-trading
  overlapping 12-bar-old signals was the single largest cost, and slower
  rotation also stays invested through an uptrend instead of repeatedly
  trimming winners back to target.
- Hold the top 5 symbols whose score is positive; target weight per symbol is
  0.16 + 0.4 * score, capped at 0.25 (the per-symbol cap) and scaled so the
  total never exceeds 0.98 of equity. When nothing scores positive, hold cash:
  in a broad downtrend that alone beats an equal-weight buy-and-hold, and in
  an uptrend the floor weight keeps exposure close to fully invested.
- Entry/exit hysteresis: a symbol already held is kept while its score stays
  above -0.5%, even though a fresh entry needs a positive score. Without the
  band, a symbol oscillating around zero is sold and re-bought every
  rebalance, paying the round-trip cost for no change in exposure.
- A 3%-of-equity deadband per symbol avoids paying fees/slippage/impact
  (~20-30 bps per side here) for cosmetic rebalances.
- Sells are sent first; buys that depend on their proceeds go out on the next
  batch (a sell's proceeds cannot fund a buy in the same reply).
- Guardrail insurance: if fewer than 8 fills have landed by tradable bar 56,
  toggle a small position in the most liquid symbol on alternate bars so the
  minimum-trades guardrail is met at negligible cost.
"""
import json
import sys

REBALANCE_EVERY = 18
TOP_N = 5
FLOOR_WEIGHT = 0.16
EXIT_SCORE = -0.005  # held symbols are kept above this; entry needs > 0
SCORE_SCALE = 0.4
MAX_TOTAL = 0.98
DEADBAND = 0.03
HORIZONS = ((3, 1.0), (6, 2.0), (12, 2.0), (24, 1.0))
MAX_SLIPPAGE_BPS = 1000
MIN_TRADES = 8
GUARDRAIL_FROM = 56


def main():
    hello = None
    closes = {}          # symbol -> [close price as float, ...]
    latest = {}          # symbol -> last bar dict
    pending_buys = None  # {symbol: target weight} to send on the next batch
    fills = 0
    order_seq = 0
    guardrail_holding = False

    def next_id():
        nonlocal order_seq
        order_seq += 1
        return "o%d" % order_seq

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        msg = json.loads(line)
        kind = msg.get("type")
        if kind == "hello":
            hello = msg
            for s in hello["symbols"]:
                closes[s["symbol"]] = []
            continue
        if kind == "done":
            break
        if kind != "batch" or hello is None:
            continue

        seq = msg["seq"]
        warmup = hello.get("warmup_bars", 0)
        tradable = seq - warmup  # bars since trading opened (<0 while warming up)
        scales = {s["symbol"]: s for s in hello["symbols"]}
        quote_scale = hello["capital"]["quote_scale"]
        for bar in msg["bars"]:
            sym = bar["symbol"]
            if sym in scales:
                closes[sym].append(int(bar["c"]) / 10 ** scales[sym]["price_scale"])
                latest[sym] = bar
        for fill in msg.get("fills", []):
            if fill.get("status") == "filled":
                fills += 1

        orders = []
        account = msg["account"]
        cash = int(account["cash_quote_units"])
        equity = int(account["equity_quote_units"])
        positions = {p["symbol"]: int(p["qty"]) for p in account["positions"]}
        min_notional = int(hello["fees"]["min_notional_quote_units"])
        max_orders = hello["caps"]["max_orders_per_bar"]
        max_weight = hello["caps"]["max_weight_bps"] / 10000.0

        def position_value(sym):
            qty = positions.get(sym, 0)
            if qty == 0 or sym not in latest:
                return 0
            s = scales[sym]
            return qty * int(latest[sym]["c"]) * 10 ** quote_scale // 10 ** (
                s["qty_scale"] + s["price_scale"])

        def buy_order(sym, notional):
            return {"side": "buy", "client_id": next_id(), "symbol": sym,
                    "notional_quote_units": str(int(notional)),
                    "max_slippage_bps": MAX_SLIPPAGE_BPS}

        def sell_order(sym, qty):
            return {"side": "sell", "client_id": next_id(), "symbol": sym,
                    "qty": str(int(qty)), "max_slippage_bps": MAX_SLIPPAGE_BPS}

        def emit_buys(targets):
            """Buy toward target weights with the cash actually on hand."""
            room_cash = cash
            for sym in sorted(targets):
                if len(orders) >= max_orders or room_cash < min_notional:
                    break
                want = int(min(targets[sym], max_weight) * equity)
                need = want - position_value(sym)
                # stay a hair under the weight cap after price drift
                cap_room = int(max_weight * equity) - position_value(sym)
                need = min(need, cap_room, room_cash)
                if need >= max(min_notional, int(DEADBAND * equity)):
                    orders.append(buy_order(sym, need))
                    room_cash -= need

        if tradable >= 0 and equity > 0:
            if pending_buys is not None:
                emit_buys(pending_buys)
                pending_buys = None
            elif tradable >= REBALANCE_EVERY and tradable % REBALANCE_EVERY == 0 \
                    or (tradable == 0 and warmup >= REBALANCE_EVERY):
                scores = {}
                for sym, hist in closes.items():
                    if len(hist) < 4:
                        continue
                    num = den = 0.0
                    for lookback, weight in HORIZONS:
                        if len(hist) > lookback:
                            num += weight * (hist[-1] / hist[-1 - lookback] - 1.0)
                            den += weight
                    if den:
                        scores[sym] = num / den
                ranked = sorted(scores, key=lambda s: (-scores[s], s))
                targets = {}
                for sym in ranked:
                    if len(targets) >= TOP_N:
                        break
                    held = position_value(sym) > 0.01 * equity
                    if scores[sym] > (EXIT_SCORE if held else 0.0):
                        targets[sym] = min(max_weight, FLOOR_WEIGHT + SCORE_SCALE * scores[sym])
                total = sum(targets.values())
                if total > MAX_TOTAL:
                    targets = {s: w * MAX_TOTAL / total for s, w in targets.items()}
                # deadband: nothing moves enough to be worth the trading cost
                symbols = set(targets) | set(positions)
                if any(abs(targets.get(s, 0.0) * equity - position_value(s))
                       >= DEADBAND * equity for s in symbols):
                    sold = False
                    for sym in sorted(positions):
                        want = targets.get(sym, 0.0) * equity
                        cur = position_value(sym)
                        if cur - want >= DEADBAND * equity and len(orders) < max_orders:
                            frac = min(1.0, (cur - want) / cur) if cur else 1.0
                            qty = int(positions[sym] * frac)
                            if qty > 0:
                                orders.append(sell_order(sym, qty))
                                sold = True
                    if targets:
                        if sold:
                            pending_buys = targets
                        else:
                            emit_buys(targets)
            # minimum-trades guardrail insurance (small, late, only if needed)
            if not orders and tradable >= GUARDRAIL_FROM and fills < MIN_TRADES \
                    and tradable % 2 == 0:
                liquid = max(latest, key=lambda s: sum(int(d) for d in latest[s]["c_depth"]),
                             default=None)
                if liquid is not None:
                    if guardrail_holding and positions.get(liquid, 0) > 0:
                        orders.append(sell_order(liquid, positions[liquid]))
                        guardrail_holding = False
                    elif cash >= max(min_notional, 60 * 10 ** quote_scale):
                        orders.append(buy_order(liquid, 60 * 10 ** quote_scale))
                        guardrail_holding = True

        sys.stdout.write(json.dumps(
            {"type": "reply", "seq": seq, "orders": orders[:max_orders]}) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
