// Duel-log JSON export and import. An exported log carries the seed, both
// bots, every order and event, the totals and the log hash. Importing
// re-runs the duel from the seed and verifies the hash, so a tampered or
// stale log is caught instead of trusted.
import { runDuel, hashDuelLog } from './duel-engine.js';
import { botById, referenceBots } from './reference-bots.js';

/** Serialize a full duel log to pretty JSON for download or copy-paste. */
export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}

/** Trigger a browser download of the duel log as botarena-duel-<seed>.json. */
export function downloadDuelLogJSON(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `botarena-duel-seed-${log.seed}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Parse and verify an imported duel log. Returns { ok, log, message }:
 * the log is only accepted if re-running its seed with its two bots
 * reproduces the identical hash.
 */
export function importDuelLogJSON(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, log: null, message: 'Not valid JSON.' };
  }
  if (!parsed || parsed.format !== 'botarena/duel-log/v1') {
    return { ok: false, log: null, message: 'Not a botarena/duel-log/v1 log.' };
  }
  const known = (id) => referenceBots.some((b) => b.id === id);
  if (!known(parsed.botA) || !known(parsed.botB)) {
    return { ok: false, log: null, message: `Unknown bot in log (${parsed.botA} vs ${parsed.botB}).` };
  }
  const { hash, ...unsigned } = parsed;
  if (hashDuelLog(unsigned) !== hash) {
    return { ok: false, log: null, message: 'Hash mismatch: the log was edited after export.' };
  }
  const rerun = runDuel(parsed.seed, botById(parsed.botA), botById(parsed.botB));
  if (rerun.hash !== hash) {
    return { ok: false, log: null, message: 'Re-running the seed does not reproduce this log.' };
  }
  return {
    ok: true,
    log: rerun,
    message: `Verified: seed ${rerun.seed} re-runs to hash ${rerun.hash.slice(0, 12)}… — ${rerun.result}.`,
  };
}
