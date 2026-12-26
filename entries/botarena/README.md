# BotArena — a replayable duel arena for autonomous bots

A complete, offline browser app where two bot strategies bid sealed bids on
delivery orders. Watch a duel live, replay a loss order by order, run a
round-robin league, and compare two versions of your bot on identical tasks.
No network requests, no money, no sign-in, no build step.

## Open the app

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Then open <http://localhost:8080>. (Any static HTTP server over `game/`
works; ES modules do not load from `file://`.)

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units**
  and pays at most **8–28 points** (its price ceiling).
- Each bot starts each playing with **24 capacity units**. Cost is
  **3 points per capacity unit**.
- On every order both bots see the order size, the ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only **above cost**, **at or below the ceiling**, with
  **enough capacity left**. The **lowest valid bid wins**; on equal bids
  **Seat A has fixed priority** (shown in the arena). No valid bid ⇒ the
  order goes to nobody.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same 30-order sequence is **played twice with the seats swapped**.
  Higher total wins the duel; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play / pause / step forward /
   step back through all 60 events with both bids, the winner, capacity
   pips and running scores visible.
2. **Replay** — open any finished duel from its seed, scrub every order,
   read why each order was won or lost, and see the seed + duel-log hash
   verified by re-running the duel.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, five seeds) with wins / draws / losses, league points
   (3 per win, 1 per draw) and average score.
4. **Versions** — bot version X vs version Y against the same three
   opponents on the same seeds: score difference plus every order whose
   result changed.
5. **Developer** — the bot interface and JSON export / import of a full
   duel log (import re-runs the seed and verifies the hash).

## Determinism

Same seed + same two bots ⇒ exactly the same duel log, on any machine. The
seed and a short hash of the log are shown at the top of every screen.

## The bot interface

A bot is a JavaScript object in `game/src/reference-bots.js`:

```js
export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  strategy: 'One line on how it bids.',
  bid(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, random }
    if (state.capacityLeft < state.size) return null; // pass
    const headroom = state.ceiling - state.cost;
    if (headroom < 2) return null;
    return state.cost + 2; // sealed integer bid
  },
};
```

Add it to the `referenceBots` array and it enters the arena, league and
version comparison. `state.random()` is seeded per duel, bot, seat and
order, so randomized bots still replay exactly. Built-ins: **Sprint**
(volume), **Marge** (margin), **Taktik v1 / v2** (capacity-aware, v2 adds
an endgame dump), **Sparsam** (small rich orders only), **Zufall-fix**
(seeded pseudo-random).

## Layout

- `game/index.html` — the app shell (five screens)
- `game/src/duel-engine.js` — deterministic engine: orders, bids, hash, log
- `game/src/reference-bots.js` — the built-in bots + interface
- `game/src/league-and-versions.js` — leaderboard & version comparison
- `game/src/duel-log-export-import.js` — JSON log export / import / verify
- `game/src/arena-app.js`, `game/src/arena-style.css` — UI
- `main.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `screenshots/` — real captures of the running app (see `shots.json`)

## License

MIT — see `LICENSE`. No third-party libraries; everything is hand-written
plain JavaScript/CSS.
