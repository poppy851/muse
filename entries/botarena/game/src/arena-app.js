// BotArena app shell: five screens (Arena, Replay, Leaderboard, Versions,
// Developer), every number computed live by duel-engine.js. Query params
// ?shot=arena|replay|leaderboard|versions&seed=42&step=17 open a screen at
// a fixed duel step, which is how the entry screenshots were captured.
import { runDuel, allEvents, START_CAPACITY } from './duel-engine.js';
import { referenceBots, botById } from './reference-bots.js';
import { runLeaderboard, compareBotVersions, LEAGUE_SEEDS, VERSION_SEEDS } from './league-and-versions.js';
import { exportDuelLogJSON, downloadDuelLogJSON, importDuelLogJSON } from './duel-log-export-import.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- shared state ----------
let currentLog = null;   // the duel the Arena/Replay/export are showing
let arenaStep = 0;       // events revealed in the Arena (0..60)
let replayStep = 0;      // events revealed in the Replay (0..60)
let playTimer = null;

function fillBotSelect(select, selectedId) {
  select.innerHTML = referenceBots
    .map((b) => `<option value="${b.id}"${b.id === selectedId ? ' selected' : ''}>${esc(b.name)}</option>`)
    .join('');
}

function setBanner(log) {
  $('banner-seed').textContent = log.seed;
  $('banner-hash').textContent = log.hash.slice(0, 12);
}

function switchScreen(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
}

// ---------- duel stage rendering (Arena + Replay share it) ----------
function capacityPips(left) {
  let pips = '';
  for (let i = 0; i < START_CAPACITY; i++) pips += `<span class="pip${i < left ? ' full' : ''}"></span>`;
  return pips;
}

function bidChip(bid, valid, won) {
  if (bid === null) return '<span class="bid-chip pass">PASS</span>';
  if (!valid) return `<span class="bid-chip invalid">bid ${bid} ✗</span>`;
  return `<span class="bid-chip${won ? ' won' : ''}">bid ${bid}${won ? ' 🏆' : ''}</span>`;
}

function botCard(seat, bot, score, capacity, bid, valid, won) {
  return `<div class="card bot-card seat-${seat.toLowerCase()}${won ? ' winner-flash' : ''}">
    <div class="seat-tag">SEAT ${seat}${seat === 'A' ? ' · tie priority' : ''}</div>
    <div class="bot-name">${esc(bot.name)}</div>
    <div class="bot-strategy">${esc(bot.strategy)}</div>
    <div class="big-score">${score}</div>
    <div class="score-label">POINTS THIS PLAYING</div>
    <div>${bidChip(bid, valid, won)}</div>
    <div class="capacity">
      <div class="cap-label"><span>Capacity left</span><b>${capacity} / ${START_CAPACITY}</b></div>
      <div class="pips">${capacityPips(capacity)}</div>
    </div>
  </div>`;
}

function orderStrip(log, playingIndex, revealed) {
  const events = log.playings[playingIndex].events;
  const cells = events.map((e, i) => {
    const globalIndex = playingIndex * 30 + i;
    if (globalIndex >= revealed) return `<span class="cell" data-step="${globalIndex + 1}">${i + 1}</span>`;
    const cls = e.winnerSeat === 'A' ? 'won-a' : e.winnerSeat === 'B' ? 'won-b' : 'unfilled';
    const mark = e.winnerSeat === null ? '∅' : `+${e.profit}`;
    return `<span class="cell ${cls}${globalIndex === revealed - 1 ? ' current' : ''}" data-step="${globalIndex + 1}" title="Order ${i + 1}: ${esc(e.reason)}">${mark}</span>`;
  }).join('');
  const p = log.playings[playingIndex];
  return `<div class="playing-label">Playing ${playingIndex + 1} — Seat A: ${esc(botById(p.seatA).name)} · Seat B: ${esc(botById(p.seatB).name)}</div>
    <div class="order-strip">${cells}</div>`;
}

/** Render the duel at `revealed` events (0 = before order 1, 60 = finished). */
function renderStage(stageEl, log, revealed) {
  const events = allEvents(log);
  const current = revealed > 0 ? events[revealed - 1] : null;
  const playingIndex = current ? current.playing - 1 : 0;
  const playing = log.playings[playingIndex];
  const botSeatA = botById(playing.seatA);
  const botSeatB = botById(playing.seatB);
  const scoreA = current && current.playing === playingIndex + 1 ? current.scoreA : 0;
  const scoreB = current && current.playing === playingIndex + 1 ? current.scoreB : 0;
  const capA = current && current.playing === playingIndex + 1 ? current.capacityA : START_CAPACITY;
  const capB = current && current.playing === playingIndex + 1 ? current.capacityB : START_CAPACITY;

  let orderCard;
  if (!current) {
    orderCard = `<div class="card order-card">
      <div class="order-title">READY</div>
      <div class="order-size">30 orders</div>
      <div class="order-meta"><span>seed <b>${esc(log.seed)}</b></span></div>
      <div class="verdict">Press Play or Step — both bots bid sealed, lowest valid bid wins.<span class="why">The same 30 orders are then replayed with seats swapped.</span></div>
    </div>`;
  } else {
    const verdict = current.winnerSeat === null
      ? '∅ Order unfilled'
      : `${esc(botById(current.winnerBot).name)} (Seat ${current.winnerSeat}) wins +${current.profit}`;
    orderCard = `<div class="card order-card">
      <div class="order-title">PLAYING ${current.playing} · ORDER ${current.index + 1} / 30</div>
      <div class="order-size">📦 ${current.size} units</div>
      <div class="order-meta"><span>ceiling <b>${current.ceiling}</b></span><span>cost <b>${current.cost}</b></span></div>
      <div class="verdict">${verdict}<span class="why">Why: ${esc(current.reason)}.</span></div>
    </div>`;
  }

  const finished = revealed >= 60;
  const totals = finished
    ? `<div class="card totals-bar"><span>${esc(botById(log.botA).name)} ${log.totals[log.botA]}</span><span>—</span>
       <span>${log.totals[log.botB]} ${esc(botById(log.botB).name)}</span>
       <span class="result">${log.winner === null ? '🤝 Draw' : `🏆 ${esc(botById(log.winner).name)} wins the duel`}</span></div>`
    : '';

  stageEl.innerHTML = `
    <div class="stage-grid">
      ${botCard('A', botSeatA, scoreA, capA, current?.bidA ?? null, current?.validA, current?.winnerSeat === 'A')}
      ${orderCard}
      ${botCard('B', botSeatB, scoreB, capB, current?.bidB ?? null, current?.validB, current?.winnerSeat === 'B')}
    </div>
    ${totals}
    <div class="card progress-wrap">
      ${orderStrip(log, 0, revealed)}
      ${orderStrip(log, 1, revealed)}
      <div class="playing-label">Amber cell = Seat A won · teal = Seat B won · ∅ = no valid bid · number = profit. Click a cell to jump there.</div>
    </div>`;
  stageEl.querySelectorAll('.cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      const step = Number(cell.dataset.step);
      if (stageEl.id === 'arena-stage') { arenaStep = step; renderArena(); }
      else { replayStep = step; renderReplay(); }
    });
  });
}

// ---------- Arena ----------
function newArenaDuel() {
  stopPlaying();
  currentLog = runDuel($('arena-seed').value.trim() || '42', botById($('arena-bot-a').value), botById($('arena-bot-b').value));
  arenaStep = 0;
  setBanner(currentLog);
  syncReplayControls();
  renderArena();
}
function renderArena() {
  renderStage($('arena-stage'), currentLog, arenaStep);
  $('arena-play').textContent = playTimer ? '⏸ Pause' : arenaStep >= 60 ? '↺ Replay duel' : '▶ Play';
}
function stopPlaying() {
  if (playTimer) { clearInterval(playTimer); playTimer = null; }
}
function togglePlay() {
  if (playTimer) { stopPlaying(); renderArena(); return; }
  if (arenaStep >= 60) arenaStep = 0;
  playTimer = setInterval(() => {
    arenaStep++;
    if (arenaStep >= 60) stopPlaying();
    renderArena();
  }, Number($('arena-speed').value));
  renderArena();
}

// ---------- Replay ----------
function syncReplayControls() {
  $('replay-bot-a').value = currentLog.botA;
  $('replay-bot-b').value = currentLog.botB;
  $('replay-seed').value = currentLog.seed;
}
function openReplay() {
  currentLog = runDuel($('replay-seed').value.trim() || '42', botById($('replay-bot-a').value), botById($('replay-bot-b').value));
  // Determinism check, shown to the user: re-run and compare hashes.
  const rerun = runDuel(currentLog.seed, botById(currentLog.botA), botById(currentLog.botB));
  $('replay-verify').textContent = rerun.hash === currentLog.hash
    ? `✓ re-run from seed reproduces hash ${currentLog.hash.slice(0, 12)}…`
    : '✗ hash mismatch!';
  setBanner(currentLog);
  renderReplay();
  renderArena();
}
function renderReplay() {
  renderStage($('replay-stage'), currentLog, replayStep);
  $('replay-slider').value = replayStep;
  $('replay-position').textContent = replayStep === 0
    ? 'before order 1'
    : `event ${replayStep} / 60 · playing ${replayStep > 30 ? 2 : 1}, order ${((replayStep - 1) % 30) + 1}`;
}

// ---------- Leaderboard ----------
function renderLeaderboard() {
  const { rows, fixtures } = runLeaderboard();
  $('league-seeds').textContent = LEAGUE_SEEDS.join(', ');
  const body = rows.map((r) => `<tr class="${r.rank === 1 ? 'champion' : ''}">
    <td>${r.rank === 1 ? '👑 ' : ''}${r.rank}. <b>${esc(r.name)}</b></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.leaguePoints}</b></td><td>${r.averageScore.toFixed(1)}</td></tr>`).join('');
  $('leaderboard-stage').innerHTML = `<div class="card">
    <table><thead><tr><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League points</th><th>Avg score / duel</th></tr></thead>
    <tbody>${body}</tbody></table>
    <p class="muted">${fixtures.length} duels computed live from the engine just now (${referenceBots.length} bots, every pair, ${LEAGUE_SEEDS.length} seeds, seats swapped in each duel). Re-running gives the identical table — the league is deterministic too.</p>
  </div>`;
}

// ---------- Version comparison ----------
function renderVersions() {
  const xId = $('version-x').value;
  const yId = $('version-y').value;
  $('version-seeds').textContent = VERSION_SEEDS.join(', ');
  const opponents = referenceBots.filter((b) => b.id !== xId && b.id !== yId).slice(0, 3).map((b) => b.id);
  const cmp = compareBotVersions(xId, yId, opponents);
  const diff = (d) => `<span class="${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d > 0 ? '+' : ''}${d}</span>`;
  const perOpponent = cmp.perOpponent.map((r) => `<tr>
    <td>vs <b>${esc(r.opponent)}</b></td><td>${r.scoreX}</td><td>${r.scoreY}</td><td>${diff(r.difference)}</td></tr>`).join('');
  const changed = cmp.changedOrders.slice(0, 14).map((c) => `<tr>
    <td>${esc(c.opponent)} · seed ${c.seed} · playing ${c.playing} · order ${c.order} (📦${c.size}, ceiling ${c.ceiling})</td>
    <td>${esc(c.before)}</td><td>${esc(c.after)}</td><td>${diff(c.delta)}</td></tr>`).join('');
  $('versions-stage').innerHTML = `
    <div class="card totals-bar">
      <span>${esc(cmp.versionX)}: ${cmp.totalX} pts (${cmp.recordX})</span><span>→</span>
      <span>${esc(cmp.versionY)}: ${cmp.totalY} pts (${cmp.recordY})</span>
      <span class="result">difference ${diff(cmp.difference)}</span>
    </div>
    <div class="card"><table>
      <thead><tr><th>Opponent (same 5 seeds each)</th><th>${esc(cmp.versionX)}</th><th>${esc(cmp.versionY)}</th><th>Difference</th></tr></thead>
      <tbody>${perOpponent}</tbody></table></div>
    <div class="card">
      <h3 style="margin-top:0">Orders where the result changed (${cmp.changedOrders.length} total, biggest swings first)</h3>
      <table><thead><tr><th>Order</th><th>${esc(cmp.versionX)}</th><th>${esc(cmp.versionY)}</th><th>Δ profit</th></tr></thead>
      <tbody>${changed || '<tr><td colspan="4">No order changed — the versions bid identically here.</td></tr>'}</tbody></table>
    </div>`;
}

// ---------- Developer ----------
function renderDeveloper() {
  $('dev-bot-list').innerHTML = '<h3>Built-in bots</h3>' + referenceBots.map((b) =>
    `<div class="bot-list-row"><b>${esc(b.name)}</b><span>${esc(b.strategy)}</span></div>`).join('');
}

// ---------- wiring ----------
function init() {
  fillBotSelect($('arena-bot-a'), 'taktik-v2');
  fillBotSelect($('arena-bot-b'), 'taktik-v1');
  fillBotSelect($('replay-bot-a'), 'taktik-v2');
  fillBotSelect($('replay-bot-b'), 'taktik-v1');
  fillBotSelect($('version-x'), 'taktik-v1');
  fillBotSelect($('version-y'), 'taktik-v2');

  document.querySelectorAll('.tab').forEach((t) =>
    t.addEventListener('click', () => switchScreen(t.dataset.screen)));

  $('arena-new').addEventListener('click', newArenaDuel);
  $('arena-play').addEventListener('click', togglePlay);
  $('arena-step').addEventListener('click', () => { stopPlaying(); arenaStep = Math.min(60, arenaStep + 1); renderArena(); });
  $('arena-back').addEventListener('click', () => { stopPlaying(); arenaStep = Math.max(0, arenaStep - 1); renderArena(); });
  $('arena-speed').addEventListener('change', () => { if (playTimer) { stopPlaying(); togglePlay(); } });

  $('replay-open').addEventListener('click', () => { replayStep = 0; openReplay(); });
  $('replay-prev').addEventListener('click', () => { replayStep = Math.max(0, replayStep - 1); renderReplay(); });
  $('replay-next').addEventListener('click', () => { replayStep = Math.min(60, replayStep + 1); renderReplay(); });
  $('replay-slider').addEventListener('input', (e) => { replayStep = Number(e.target.value); renderReplay(); });

  $('league-run').addEventListener('click', renderLeaderboard);
  $('versions-run').addEventListener('click', renderVersions);

  $('dev-export').addEventListener('click', () => {
    $('dev-log-text').value = exportDuelLogJSON(currentLog);
    downloadDuelLogJSON(currentLog);
  });
  $('dev-copy').addEventListener('click', async () => {
    $('dev-log-text').value = exportDuelLogJSON(currentLog);
    try { await navigator.clipboard.writeText($('dev-log-text').value); $('dev-import-result').textContent = 'Copied.'; }
    catch { $('dev-import-result').textContent = 'Select the text and copy manually.'; }
  });
  const doImport = (text) => {
    const result = importDuelLogJSON(text);
    $('dev-import-result').textContent = result.message;
    $('dev-import-result').style.color = result.ok ? 'var(--green)' : 'var(--red)';
    if (result.ok) {
      currentLog = result.log;
      arenaStep = 60;
      replayStep = 60;
      setBanner(currentLog);
      syncReplayControls();
      renderArena();
      renderReplay();
    }
  };
  $('dev-import').addEventListener('click', () => doImport($('dev-log-text').value));
  $('dev-import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) doImport(await file.text());
  });

  renderDeveloper();
  renderLeaderboard();
  renderVersions();
  newArenaDuel();

  // Screenshot / deep-link mode: open a screen at a fixed step of a fixed seed.
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    if (params.get('seed')) { $('arena-seed').value = params.get('seed'); newArenaDuel(); }
    const step = Math.max(0, Math.min(60, Number(params.get('step') ?? 0)));
    arenaStep = step;
    replayStep = step;
    renderArena();
    openReplay();
    switchScreen(['arena', 'replay', 'leaderboard', 'versions', 'developer'].includes(shot) ? shot : 'arena');
  }
}

init();
