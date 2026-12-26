// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel is exactly 30 orders (size 1-5, price ceiling 8-28). Each bot starts
// every playing with 24 capacity units. Cost is 3 points per capacity unit.
// A bid is valid only above cost, at or below the ceiling, with enough
// capacity left. The lowest valid bid wins and earns bid minus cost; on equal
// bids Seat A has fixed priority. The same order sequence is played twice
// with the seats swapped; the higher total wins, equal totals draw.
// Same seed + same two bots always produce exactly the same duel log.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A'; // fixed seat priority on equal bids

/** Hash any seed text/number to a 32-bit integer (FNV-1a). */
export function hashSeed(seed) {
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32): same seed, same stream, every machine. */
export function seededRandom(seed) {
  let a = hashSeed(seed);
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders a seed deals: size 1-5 units, ceiling 8-28 points. */
export function generateOrders(seed) {
  const rand = seededRandom(`orders:${seed}`);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

/** Why a submitted bid does or does not count for this order. */
export function judgeBid(bid, order, capacityLeft) {
  const cost = COST_PER_UNIT * order.size;
  if (bid === null || bid === undefined) return { valid: false, why: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, why: 'not an integer bid' };
  if (capacityLeft < order.size) return { valid: false, why: `only ${capacityLeft} capacity left, needs ${order.size}` };
  if (bid <= cost) return { valid: false, why: `bid ${bid} is not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, why: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, why: 'valid bid' };
}

/**
 * Play one sequence of orders with botSeatA in Seat A and botSeatB in Seat B.
 * Each bot sees only the order size, the ceiling and its own remaining
 * capacity (plus orders left and its own seeded random stream).
 */
export function playSequence(orders, botSeatA, botSeatB, seed, playing) {
  const seats = [
    { seat: 'A', bot: botSeatA, capacity: START_CAPACITY, score: 0 },
    { seat: 'B', bot: botSeatB, capacity: START_CAPACITY, score: 0 },
  ];
  const events = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const bids = seats.map((s) => {
      const visibleState = {
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size,
        ceiling: order.ceiling,
        cost,
        capacityLeft: s.capacity,
        // A bot's private deterministic stream: seeded by duel, bot and seat,
        // so a replay deals it exactly the same numbers.
        random: seededRandom(`bot:${seed}:${playing}:${s.bot.id}:${s.seat}:${order.index}`),
      };
      let bid = null;
      try { bid = s.bot.bid(visibleState); } catch { bid = null; }
      return bid === undefined ? null : bid;
    });
    const judged = seats.map((s, i) => judgeBid(bids[i], order, s.capacity));
    let winner = null; // seat index, or null: no valid bid, order unfilled
    let reason;
    if (judged[0].valid && judged[1].valid) {
      if (bids[0] < bids[1]) { winner = 0; reason = `Seat A bid lower (${bids[0]} < ${bids[1]})`; }
      else if (bids[1] < bids[0]) { winner = 1; reason = `Seat B bid lower (${bids[1]} < ${bids[0]})`; }
      else { winner = 0; reason = `equal bids ${bids[0]} — fixed Seat ${TIE_PRIORITY_SEAT} priority wins`; }
    } else if (judged[0].valid || judged[1].valid) {
      winner = judged[0].valid ? 0 : 1;
      reason = `only Seat ${seats[winner].seat} made a valid bid (Seat ${seats[1 - winner].seat} ${judged[1 - winner].why})`;
    } else {
      reason = `no valid bid — order unfilled (Seat A ${judged[0].why}; Seat B ${judged[1].why})`;
    }
    let profit = 0;
    if (winner !== null) {
      profit = bids[winner] - cost;
      seats[winner].capacity -= order.size;
      seats[winner].score += profit;
    }
    events.push({
      playing,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost,
      bidA: bids[0],
      bidB: bids[1],
      validA: judged[0].valid,
      validB: judged[1].valid,
      winnerSeat: winner === null ? null : seats[winner].seat,
      winnerBot: winner === null ? null : seats[winner].bot.id,
      profit,
      reason,
      capacityA: seats[0].capacity,
      capacityB: seats[1].capacity,
      scoreA: seats[0].score,
      scoreB: seats[1].score,
    });
  }
  return {
    playing,
    seatA: botSeatA.id,
    seatB: botSeatB.id,
    events,
    scoreA: seats[0].score,
    scoreB: seats[1].score,
    capacityA: seats[0].capacity,
    capacityB: seats[1].capacity,
  };
}

/** Short stable hash of a duel log (cyrb53 over its canonical JSON). */
export function hashDuelLog(logWithoutHash) {
  const text = JSON.stringify(logWithoutHash);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/**
 * Run a full duel: the seed's 30 orders played twice, seats swapped.
 * Returns the complete duel log — the replay, export and hash all read this.
 */
export function runDuel(seed, botA, botB) {
  const orders = generateOrders(seed);
  const first = playSequence(orders, botA, botB, seed, 1);
  const second = playSequence(orders, botB, botA, seed, 2); // seats swapped
  const totalA = first.scoreA + second.scoreB;
  const totalB = first.scoreB + second.scoreA;
  const log = {
    format: 'botarena/duel-log/v1',
    seed: String(seed),
    botA: botA.id,
    botB: botB.id,
    rules: {
      orders: ORDERS_PER_DUEL,
      startCapacity: START_CAPACITY,
      costPerUnit: COST_PER_UNIT,
      tiePrioritySeat: TIE_PRIORITY_SEAT,
      playings: 'same 30 orders twice, seats swapped',
    },
    orders,
    playings: [first, second],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winner: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
    result: totalA === totalB ? 'draw' : `${totalA > totalB ? botA.id : botB.id} wins ${Math.max(totalA, totalB)}–${Math.min(totalA, totalB)}`,
  };
  log.hash = hashDuelLog(log);
  return log;
}

/** Flatten a duel log to its 60 events in play order (playing 1, then 2). */
export function allEvents(log) {
  return [...log.playings[0].events, ...log.playings[1].events];
}
