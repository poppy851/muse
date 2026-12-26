// Leaderboard (round-robin league) and version comparison, both computed
// live from the duel engine on fixed seed sets — never hard-coded results.
import { runDuel, allEvents } from './duel-engine.js';
import { referenceBots, botById } from './reference-bots.js';

export const LEAGUE_SEEDS = [11, 42, 137, 2026, 777];

/**
 * Round-robin of all built-in bots: every pair meets on every league seed,
 * and each duel already plays the sequence twice with seats swapped, so
 * both seat orders are covered. League points: 3 per win, 1 per draw.
 */
export function runLeaderboard(seeds = LEAGUE_SEEDS) {
  const table = new Map(referenceBots.map((b) => [b.id, {
    id: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0, averageScore: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < referenceBots.length; i++) {
    for (let j = i + 1; j < referenceBots.length; j++) {
      for (const seed of seeds) {
        const a = referenceBots[i];
        const b = referenceBots[j];
        const log = runDuel(seed, a, b);
        fixtures.push({ seed, a: a.id, b: b.id, scoreA: log.totals[a.id], scoreB: log.totals[b.id], winner: log.winner, hash: log.hash });
        for (const [bot, mine, theirs] of [[a, log.totals[a.id], log.totals[b.id]], [b, log.totals[b.id], log.totals[a.id]]]) {
          const row = table.get(bot.id);
          row.played++;
          row.totalScore += mine;
          if (mine > theirs) { row.wins++; row.leaguePoints += 3; }
          else if (mine === theirs) { row.draws++; row.leaguePoints += 1; }
          else row.losses++;
        }
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) row.averageScore = row.played ? row.totalScore / row.played : 0;
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  rows.forEach((row, i) => { row.rank = i + 1; });
  return { seeds, rows, fixtures };
}

export const VERSION_SEEDS = [42, 137, 2026, 777, 31337];

/**
 * Version comparison: bot version X and version Y each face the same three
 * opponents on the same seeds. Reports the score difference per opponent
 * and every order whose outcome changed between the two versions.
 */
export function compareBotVersions(versionXId, versionYId, opponentIds, seeds = VERSION_SEEDS) {
  const versionX = botById(versionXId);
  const versionY = botById(versionYId);
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  let winsX = 0;
  let winsY = 0;
  let drawsX = 0;
  let drawsY = 0;
  for (const opponentId of opponentIds) {
    const opponent = botById(opponentId);
    let scoreX = 0;
    let scoreY = 0;
    for (const seed of seeds) {
      const logX = runDuel(seed, versionX, opponent);
      const logY = runDuel(seed, versionY, opponent);
      scoreX += logX.totals[versionX.id];
      scoreY += logY.totals[versionY.id];
      if (logX.winner === versionX.id) winsX++; else if (logX.winner === null) drawsX++;
      if (logY.winner === versionY.id) winsY++; else if (logY.winner === null) drawsY++;
      const eventsX = allEvents(logX);
      const eventsY = allEvents(logY);
      for (let k = 0; k < eventsX.length; k++) {
        const ex = eventsX[k];
        const ey = eventsY[k];
        // Compare from the versioned bot's point of view: did it win this
        // order, and what profit did it take?
        const wonX = ex.winnerBot === versionX.id;
        const wonY = ey.winnerBot === versionY.id;
        const profitX = wonX ? ex.profit : 0;
        const profitY = wonY ? ey.profit : 0;
        if (wonX !== wonY || profitX !== profitY) {
          changedOrders.push({
            opponent: opponent.name,
            seed,
            playing: ex.playing,
            order: ex.index + 1,
            size: ex.size,
            ceiling: ex.ceiling,
            before: wonX ? `won +${profitX}` : 'did not win',
            after: wonY ? `won +${profitY}` : 'did not win',
            delta: profitY - profitX,
          });
        }
      }
    }
    perOpponent.push({ opponent: opponent.name, scoreX, scoreY, difference: scoreY - scoreX });
    totalX += scoreX;
    totalY += scoreY;
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    versionX: versionX.name,
    versionY: versionY.name,
    seeds,
    perOpponent,
    totalX,
    totalY,
    difference: totalY - totalX,
    recordX: `${winsX}W ${drawsX}D`,
    recordY: `${winsY}W ${drawsY}D`,
    changedOrders,
  };
}
