// Interface: health and stamina, quest tracker, minimap, compass,
// dialogue, toasts, the parchment world map, title and help screens.
import { VIEW, WORLD, FONT, FONT_UI, PALETTE } from './config.js';
import { LANDMARKS, VILLAGES, ROADS, BEACONS } from './world-data.js';
import { clamp, dist } from './random.js';
import { currentQuest, questTarget, questProgressText } from './quests.js';

function panel(g, x, y, w, h, radius = 14) {
  g.fillStyle = PALETTE.panel;
  g.beginPath(); g.roundRect(x, y, w, h, radius); g.fill();
  g.strokeStyle = PALETTE.panelEdge; g.lineWidth = 1.6;
  g.beginPath(); g.roundRect(x, y, w, h, radius); g.stroke();
}

function text(g, value, x, y, size, color, align = 'left', font = FONT_UI, weight = '600') {
  g.font = `${weight} ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(value, x, y);
}

function bar(g, x, y, w, h, frac, color, label) {
  g.fillStyle = 'rgba(10,14,22,0.75)';
  g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
  g.fillStyle = color;
  if (frac > 0) {
    g.beginPath(); g.roundRect(x + 2, y + 2, Math.max(8, (w - 4) * clamp(frac, 0, 1)), h - 4, (h - 4) / 2); g.fill();
  }
  text(g, label, x + w / 2, y + h - 4.5, 12.5, '#ffffff', 'center');
}

export function clockLabel(state) {
  const hours = Math.floor(state.dayT * 24);
  const mins = Math.floor((state.dayT * 24 - hours) * 60);
  const phase = state.dayT < 0.26 ? 'Night' : state.dayT < 0.34 ? 'Dawn'
    : state.dayT < 0.68 ? 'Day' : state.dayT < 0.78 ? 'Dusk' : 'Night';
  return `${phase} ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function drawMinimap(g, state) {
  const w = 216, h = 158, x = VIEW.width - w - 18, y = 18;
  panel(g, x - 6, y - 6, w + 12, h + 12, 16);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, 10); g.clip();
  g.drawImage(state.world.terrain, x, y, w, h);
  const sx = (wx) => x + (wx / WORLD.width) * w;
  const sy = (wy) => y + (wy / WORLD.height) * h;
  g.strokeStyle = 'rgba(120,85,45,0.9)'; g.lineWidth = 2;
  for (const road of ROADS) {
    g.beginPath();
    road.forEach(([rx, ry], i) => (i === 0 ? g.moveTo(sx(rx), sy(ry)) : g.lineTo(sx(rx), sy(ry))));
    g.stroke();
  }
  for (const v of VILLAGES) {
    g.fillStyle = '#fff3d6';
    g.fillRect(sx(v.x) - 3.4, sy(v.y) - 3.4, 6.8, 6.8);
    g.strokeStyle = '#7a5a30'; g.lineWidth = 1.2;
    g.strokeRect(sx(v.x) - 3.4, sy(v.y) - 3.4, 6.8, 6.8);
  }
  for (const l of LANDMARKS) {
    g.fillStyle = state.discovered.includes(l.id) ? PALETTE.gold : 'rgba(255,255,255,0.65)';
    g.beginPath(); g.arc(sx(l.x), sy(l.y), 3.2, 0, Math.PI * 2); g.fill();
  }
  for (const b of BEACONS) {
    g.fillStyle = state.beaconsLit.includes(b.id) ? '#ff8a3d' : '#8d9299';
    g.beginPath();
    g.moveTo(sx(b.x), sy(b.y) - 6); g.lineTo(sx(b.x) + 5, sy(b.y) + 4); g.lineTo(sx(b.x) - 5, sy(b.y) + 4);
    g.closePath(); g.fill();
  }
  const target = questTarget(state);
  if (target) {
    g.strokeStyle = PALETTE.gold; g.lineWidth = 2; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(sx(state.player.x), sy(state.player.y)); g.lineTo(sx(target.x), sy(target.y)); g.stroke();
    g.setLineDash([]);
    const pulse = 5 + Math.sin(state.time * 5) * 2;
    g.strokeStyle = PALETTE.gold; g.lineWidth = 2.4;
    g.beginPath(); g.arc(sx(target.x), sy(target.y), pulse, 0, Math.PI * 2); g.stroke();
  }
  // Player arrow.
  const px = sx(state.player.x), py = sy(state.player.y);
  g.save(); g.translate(px, py); g.rotate(state.player.aimAngle + Math.PI / 2);
  g.fillStyle = '#2ec4b6';
  g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath(); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.6; g.stroke();
  g.restore();
  g.restore();
  text(g, 'EMBER VALE · M map', x + w / 2, y + h + 24, 12.5, PALETTE.muted, 'center');
}

function drawCompass(g, state) {
  const cx = VIEW.width / 2, y = 26;
  panel(g, cx - 190, 12, 380, 34, 17);
  const target = questTarget(state);
  const marks = [['N', -Math.PI / 2], ['E', 0], ['S', Math.PI / 2], ['W', Math.PI]];
  for (const [label, angle] of marks) {
    let rel = angle - state.player.aimAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.25) continue;
    text(g, label, cx + rel * 140, y + 6, 17, label === 'N' ? PALETTE.rose : PALETTE.text, 'center', FONT);
  }
  if (target) {
    let rel = Math.atan2(target.y - state.player.y, target.x - state.player.x) - state.player.aimAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const mx = cx + clamp(rel, -1.25, 1.25) * 140;
    g.fillStyle = PALETTE.gold;
    g.beginPath(); g.moveTo(mx, y - 9); g.lineTo(mx + 7, y + 4); g.lineTo(mx - 7, y + 4); g.closePath(); g.fill();
  }
}

export function drawHud(g, state) {
  const p = state.player;
  // Vitals and purse, top-left.
  panel(g, 18, 18, 292, 118, 16);
  text(g, '✦ Warden of the Vale', 36, 48, 19, PALETTE.parchment, 'left', FONT);
  bar(g, 36, 60, 256, 19, p.hp / p.maxHp, '#e5534b', `Health ${Math.ceil(p.hp)} / ${p.maxHp}`);
  bar(g, 36, 86, 256, 15, p.stamina / p.maxStamina, '#58c472', 'Stamina');
  text(g, `◉ ${p.coins} coins ◆ ${state.shards}/24 shards ❀ ${p.herbs} ⚑ ${state.discovered.length}/9`,
    36, 126, 14.5, PALETTE.text);

  // Quest tracker under the vitals.
  const quest = currentQuest(state);
  const target = questTarget(state);
  panel(g, 18, 148, 356, target ? 104 : 84, 16);
  text(g, quest.title, 36, 178, 18, PALETTE.gold, 'left', FONT);
  wrapText(g, quest.text, 36, 202, 322, 16.5, PALETTE.text);
  const progress = questProgressText(state);
  if (progress) text(g, progress, 36, 246, 15.5, PALETTE.teal);
  if (target) {
    const metres = Math.round(dist(p.x, p.y, target.x, target.y) / 12);
    text(g, `➤ ${target.name} · ${metres} m`, 356, 246, 15.5, PALETTE.parchment, 'right');
  }

  drawCompass(g, state);
  drawMinimap(g, state);

  // Clock and weather under the minimap.
  const weather = state.weather === 'rain' ? '☂ Rain' : state.darkness > 0.4 ? '☾ Starlight' : '☀ Fair';
  panel(g, VIEW.width - 234, 214, 216, 38, 12);
  text(g, `${clockLabel(state)} · ${weather}`, VIEW.width - 126, 239, 16, PALETTE.text, 'center');

  // Travel mode and controls hint, bottom-left.
  const mode = p.mode === 'horse' ? '🐴 Riding Bramble — Shift gallop · E dismount'
    : p.mode === 'boat' ? '⛵ Sailing — E at a shore to land'
      : 'WASD move · Shift sprint · Click/F sword · Space dash · E talk/ride · M map · H help';
  panel(g, 18, VIEW.height - 52, mode.length * 8.1 + 30, 38, 12);
  text(g, mode, 34, VIEW.height - 27, 15.5, PALETTE.muted);

  // Interact prompt.
  if (state.prompt) {
    const w = state.prompt.length * 9.4 + 44;
    panel(g, VIEW.width / 2 - w / 2, VIEW.height - 118, w, 44, 14);
    text(g, state.prompt, VIEW.width / 2, VIEW.height - 90, 18, PALETTE.parchment, 'center');
  }
  // Toast.
  if (state.toast && state.toastT > 0) {
    const w = Math.min(860, state.toast.length * 9.6 + 56);
    g.globalAlpha = clamp(state.toastT, 0, 1);
    panel(g, VIEW.width / 2 - w / 2, 64, w, 50, 16);
    text(g, state.toast, VIEW.width / 2, 97, 19, PALETTE.parchment, 'center', FONT);
    g.globalAlpha = 1;
  }
  // Dialogue box.
  if (state.dialogue) {
    panel(g, VIEW.width / 2 - 430, VIEW.height - 196, 860, 132, 18);
    text(g, state.dialogue.name, VIEW.width / 2 - 398, VIEW.height - 158, 21, PALETTE.gold, 'left', FONT);
    wrapText(g, state.dialogue.line, VIEW.width / 2 - 398, VIEW.height - 126, 796, 19, PALETTE.text, 26);
    text(g, 'E ▸', VIEW.width / 2 + 398, VIEW.height - 82, 16, PALETTE.muted, 'right');
  }
  // Objective edge arrow when the target is off-screen.
  if (target && state.screen === 'play') {
    const sx = (target.x - state.cam.x) * state.cam.zoom + VIEW.width / 2;
    const sy = (target.y - state.cam.y) * state.cam.zoom + VIEW.height / 2;
    if (sx < 40 || sx > VIEW.width - 40 || sy < 40 || sy > VIEW.height - 40) {
      const angle = Math.atan2(sy - VIEW.height / 2, sx - VIEW.width / 2);
      let ax = clamp(sx, 56, VIEW.width - 56), ay = clamp(sy, 70, VIEW.height - 70);
      if (ax < 430 && ay < 300) ay = 300; // keep clear of the vitals and quest panels
      if (ax > VIEW.width - 290 && ay < 300) ay = 300; // and of the minimap
      g.save(); g.translate(ax, ay); g.rotate(angle);
      g.fillStyle = PALETTE.gold;
      g.beginPath(); g.moveTo(20, 0); g.lineTo(-12, -13); g.lineTo(-5, 0); g.lineTo(-12, 13); g.closePath(); g.fill();
      g.restore();
    }
  }
}

function wrapText(g, value, x, y, maxWidth, size, color, lineHeight = 21) {
  g.font = `600 ${size}px ${FONT_UI}`;
  const words = value.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (g.measureText(trial).width > maxWidth && line) {
      text(g, line, x, ly, size, color);
      line = word; ly += lineHeight;
    } else line = trial;
  }
  if (line) text(g, line, x, ly, size, color);
  return ly;
}

export function drawWorldMap(g, state) {
  g.fillStyle = 'rgba(10,14,22,0.62)';
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  const h = Math.min(596, VIEW.height - 56);
  const x = 90, y = (VIEW.height - h) / 2, w = 1100;
  g.fillStyle = PALETTE.parchment;
  g.beginPath(); g.roundRect(x, y, w, h, 22); g.fill();
  g.strokeStyle = '#8a6a42'; g.lineWidth = 5;
  g.beginPath(); g.roundRect(x, y, w, h, 22); g.stroke();
  const mx = x + 36, my = y + 74, mw = w - 72, mh = h - 150;
  g.save();
  g.beginPath(); g.roundRect(mx, my, mw, mh, 14); g.clip();
  g.drawImage(state.world.terrain, mx, my, mw, mh);
  const sx = (wx) => mx + (wx / WORLD.width) * mw;
  const sy = (wy) => my + (wy / WORLD.height) * mh;
  g.strokeStyle = 'rgba(110,75,40,0.95)'; g.lineWidth = 3.4; g.lineCap = 'round';
  for (const road of ROADS) {
    g.beginPath();
    road.forEach(([rx, ry], i) => (i === 0 ? g.moveTo(sx(rx), sy(ry)) : g.lineTo(sx(rx), sy(ry))));
    g.stroke();
  }
  const target = questTarget(state);
  if (target) {
    g.strokeStyle = '#d99413'; g.lineWidth = 4; g.setLineDash([10, 8]);
    g.beginPath(); g.moveTo(sx(state.player.x), sy(state.player.y)); g.lineTo(sx(target.x), sy(target.y)); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#d99413'; g.lineWidth = 3.4;
    g.beginPath(); g.arc(sx(target.x), sy(target.y), 13 + Math.sin(state.time * 5) * 3, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
  text(g, '🗺  Map of Ember Vale — the Lantern Route', x + w / 2, y + 50, 30, '#4a3520', 'center', FONT);
  for (const v of VILLAGES) {
    g.fillStyle = '#fff8e6'; g.fillRect(sx(v.x) - 6, sy(v.y) - 6, 12, 12);
    g.strokeStyle = '#7a5a30'; g.lineWidth = 2; g.strokeRect(sx(v.x) - 6, sy(v.y) - 6, 12, 12);
    text(g, v.name, sx(v.x) + 11, sy(v.y) + 5, 16.5, '#3d2c18', 'left', FONT);
  }
  for (const l of LANDMARKS) {
    const found = state.discovered.includes(l.id);
    g.fillStyle = found ? '#d99413' : 'rgba(90,70,45,0.75)';
    g.beginPath(); g.arc(sx(l.x), sy(l.y), 5.5, 0, Math.PI * 2); g.fill();
    text(g, found ? l.name : '? ? ?', sx(l.x) + 10, sy(l.y) - 8, 15, '#5a4326', 'left', FONT);
  }
  for (const b of BEACONS) {
    g.fillStyle = state.beaconsLit.includes(b.id) ? '#ff8a3d' : '#8d9299';
    g.beginPath();
    g.moveTo(sx(b.x), sy(b.y) - 10); g.lineTo(sx(b.x) + 8, sy(b.y) + 7); g.lineTo(sx(b.x) - 8, sy(b.y) + 7);
    g.closePath(); g.fill();
  }
  const px = sx(state.player.x), py = sy(state.player.y);
  g.save(); g.translate(px, py); g.rotate(state.player.aimAngle + Math.PI / 2);
  g.fillStyle = '#147d72';
  g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; g.stroke();
  g.restore();
  text(g, 'You are here', px + 16, py + 16, 15.5, '#147d72', 'left', FONT);
  text(g, 'Gold dashes: your route · ▲ beacons · ◆ landmarks · □ villages · M or Esc to close',
    x + w / 2, y + h - 30, 16.5, '#6b5232', 'center');
  // Compass rose.
  const cx = x + w - 74, cy = y + 116;
  g.strokeStyle = '#8a6a42'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#b5542f';
  g.beginPath(); g.moveTo(cx, cy - 32); g.lineTo(cx + 8, cy); g.lineTo(cx - 8, cy); g.closePath(); g.fill();
  text(g, 'N', cx, cy - 42, 19, '#4a3520', 'center', FONT);
}

export function drawTitle(g, state) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, 'rgba(10,18,34,0.18)');
  grad.addColorStop(0.55, 'rgba(10,18,34,0.05)');
  grad.addColorStop(1, 'rgba(10,18,34,0.66)');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  text(g, 'EMBER VALE', VIEW.width / 2, 128, 92, '#fff6d8', 'center', FONT, '700');
  text(g, '— Lanterns of the Open Vale —', VIEW.width / 2, 172, 29, PALETTE.gold, 'center', FONT, 'italic');
  text(g, 'Cross a living vale on foot, by horse and by sail. Help its villages,', VIEW.width / 2, 216, 20, '#ffffff', 'center');
  text(g, 'follow the gold route, and light the four beacons before the dark settles.', VIEW.width / 2, 244, 20, '#ffffff', 'center');
  const chips = ['🗺 5 villages · 9 landmarks', '🐴 Ride Bramble', '⛵ Sail Mirror Lake', '⚔ Wisps & wolves', '☾ Day, dusk & rain'];
  const chipWidths = chips.map((chip) => chip.length * 8.3 + 26);
  let chipX = VIEW.width / 2 - (chipWidths.reduce((a, b) => a + b, 0) + 14 * (chips.length - 1)) / 2;
  chips.forEach((chip, i) => {
    const w = chipWidths[i];
    panel(g, chipX, VIEW.height - 196, w, 42, 21);
    text(g, chip, chipX + w / 2, VIEW.height - 169, 16.5, PALETTE.parchment, 'center');
    chipX += w + 14;
  });
  panel(g, VIEW.width / 2 - 330, VIEW.height - 138, 660, 104, 18);
  const pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
  g.globalAlpha = pulse;
  text(g, '▶  Press ENTER or click to begin the route', VIEW.width / 2, VIEW.height - 96, 24, PALETTE.gold, 'center', FONT);
  g.globalAlpha = 1;
  text(g, 'WASD move · Mouse aim · Click sword · E talk / ride / sail · M map · H help',
    VIEW.width / 2, VIEW.height - 58, 16.5, PALETTE.muted, 'center');
  if (state.best) text(g, state.best, VIEW.width / 2, 282, 16.5, PALETTE.parchment, 'center');
}

export function drawOverlayScreen(g, title, lines, prompt) {
  g.fillStyle = 'rgba(10,14,22,0.6)';
  g.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(g, VIEW.width / 2 - 380, VIEW.height / 2 - 210, 760, 420, 22);
  text(g, title, VIEW.width / 2, VIEW.height / 2 - 138, 46, PALETTE.parchment, 'center', FONT);
  lines.forEach((line, i) => {
    text(g, line, VIEW.width / 2, VIEW.height / 2 - 82 + i * 34, 19, PALETTE.text, 'center');
  });
  text(g, prompt, VIEW.width / 2, VIEW.height / 2 + 168, 20, PALETTE.gold, 'center', FONT);
}
