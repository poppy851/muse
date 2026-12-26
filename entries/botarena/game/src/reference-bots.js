// The built-in reference bots. A bot is a plain object with an id, a name, a
// one-line strategy note and bid(visibleState) returning an integer bid or
// null to pass. visibleState holds only what the rules let a bot see: the
// order size, the price ceiling, its own remaining capacity, orders left,
// its cost, and its own seeded random() stream. Every bot here is
// deterministic: same seed, same bids, same duel log.

/** Sprint: bids cost + 1 to win volume, spends capacity fast. */
export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  strategy: 'Bids cost + 1 on everything it can carry — wins volume, thin margin.',
  bid(state) {
    if (state.capacityLeft < state.size) return null;
    const bid = state.cost + 1;
    return bid <= state.ceiling ? bid : null;
  },
};

/** Marge: bids for margin, passes when the headroom is thin. */
export const margeBot = {
  id: 'marge',
  name: 'Marge',
  strategy: 'Keeps ~75% of the headroom above cost; passes if headroom < 4.',
  bid(state) {
    if (state.capacityLeft < state.size) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 4) return null;
    return state.cost + Math.max(1, Math.ceil(headroom * 0.75));
  },
};

/** Sparsam: only small, rich orders; hoards capacity for them. */
export const sparsamBot = {
  id: 'sparsam',
  name: 'Sparsam',
  strategy: 'Only size ≤ 3 orders with ≥ 6 profit available; bids mid-headroom.',
  bid(state) {
    if (state.capacityLeft < state.size || state.size > 3) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 6) return null;
    return state.cost + Math.max(2, Math.round(headroom * 0.55));
  },
};

/** Taktik v1: prices capacity by scarcity — dear when scarce, cheap late. */
export const taktikV1Bot = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  strategy: 'Adapts to capacity vs orders left: scarce capacity bids high, late surplus bids low.',
  bid(state) {
    if (state.capacityLeft < state.size) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 1) return null;
    // Capacity per remaining order: ~0.8 at the start (24 / 30).
    const supply = state.capacityLeft / state.ordersLeft;
    const share = supply < 0.45 ? 0.8 : supply < 0.8 ? 0.55 : 0.3;
    return state.cost + Math.max(1, Math.round(headroom * share));
  },
};

/**
 * Taktik v2: v1 plus an endgame dump and a scarcity floor. When orders are
 * running out and capacity would otherwise be wasted, it undercuts hard;
 * early on it refuses orders whose profit per capacity unit is poor.
 */
export const taktikV2Bot = {
  id: 'taktik-v2',
  name: 'Taktik v2',
  strategy: 'v1 + endgame dump (wasted capacity bids cost + 1) and a profit-per-unit floor early.',
  bid(state) {
    if (state.capacityLeft < state.size) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 1) return null;
    const supply = state.capacityLeft / state.ordersLeft;
    // Endgame: capacity that cannot be spent later is worthless — dump it.
    if (state.ordersLeft <= 6 && supply > 1.2) return state.cost + 1;
    // Early scarcity floor: skip orders paying under 1.2 profit per unit
    // while capacity is the binding constraint.
    if (supply < 0.6 && headroom / state.size < 1.2) return null;
    const share = supply < 0.45 ? 0.72 : supply < 0.8 ? 0.45 : 0.22;
    return state.cost + Math.max(1, Math.round(headroom * share));
  },
};

/** Zufall-fix: seeded pseudo-random bids — wild, but exactly replayable. */
export const zufallFixBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  strategy: 'Seeded pseudo-random bid in (cost, ceiling], passes 15% — same seed, same chaos.',
  bid(state) {
    if (state.capacityLeft < state.size) return null;
    const headroom = state.ceiling - state.cost;
    if (headroom < 1) return null;
    if (state.random() < 0.15) return null;
    return state.cost + 1 + Math.floor(state.random() * headroom);
  },
};

/** Every built-in bot, in leaderboard order. Add yours here to enter it. */
export const referenceBots = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, sparsamBot, zufallFixBot];

export function botById(id) {
  return referenceBots.find((b) => b.id === id) ?? referenceBots[0];
}
