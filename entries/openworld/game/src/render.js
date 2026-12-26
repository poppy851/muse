// Drawing the vale: terrain, water, forests, villages, landmarks,
// characters and creatures, day-night light and weather. Canvas 2D only.
import { VIEW, WORLD } from './config.js';
import { TERRAIN_SCALE } from './world-gen.js';
import { LANDMARKS, BEACONS, DOCKS, LAKE, SEA_Y } from './world-data.js';
import { createRandom, clamp, dist } from './random.js';
import { questTarget } from './quests.js';

const FLOWER_COLORS = ['#f6d365', '#f28bb4', '#ffffff', '#b39ddb', '#ff9e6e'];

// Mountain peaks along the northern snowfields (drawn, rocks collide).
const PEAKS = (() => {
  const random = createRandom(31337);
  const peaks = [];
  for (let i = 0; i < 26; i++) {
    peaks.push({ x: 3500 + random() * 1650, y: 90 + random() * 780, s: 130 + random() * 190, seed: random() });
  }
  for (let i = 0; i < 8; i++) peaks.push({ x: 2300 + random() * 1100, y: 70 + random() * 260, s: 100 + random() * 130, seed: random() });
  return peaks.sort((a, b) => a.y - b.y);
})();

function shadow(g, x, y, rx, ry, alpha = 0.22) {
  g.fillStyle = `rgba(20,35,25,${alpha})`;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
}

function drawTree(g, tree, time, dark) {
  const { x, y, size: s, kind } = tree;
  shadow(g, x + 10 * s, y + 8, 30 * s, 10 * s);
  if (kind === 'pine') {
    g.fillStyle = '#6e4a2f';
    g.fillRect(x - 4 * s, y - 18 * s, 8 * s, 22 * s);
    const greens = ['#2f5d3a', '#386b42', '#437a4c'];
    for (let i = 0; i < 3; i++) {
      const w = (46 - i * 11) * s, top = y - (96 - i * 26) * s;
      g.fillStyle = greens[i];
      g.beginPath();
      g.moveTo(x - w, y - (28 + i * 24) * s);
      g.lineTo(x, top);
      g.lineTo(x + w, y - (28 + i * 24) * s);
      g.closePath(); g.fill();
    }
    if (y < 1250) { // snow dusting
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath(); g.moveTo(x - 13 * s, y - 82 * s); g.lineTo(x, y - 98 * s); g.lineTo(x + 13 * s, y - 82 * s); g.closePath(); g.fill();
    }
  } else if (kind === 'palm') {
    g.strokeStyle = '#8a6a42'; g.lineWidth = 7 * s; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 12 * s, y - 46 * s, x + 26 * s, y - 78 * s); g.stroke();
    g.strokeStyle = '#3f8a4d'; g.lineWidth = 6 * s;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.sin(time * 0.8 + tree.seed * 9) * 0.05;
      g.beginPath();
      g.moveTo(x + 26 * s, y - 78 * s);
      g.quadraticCurveTo(x + 26 * s + Math.cos(a) * 42 * s, y - 78 * s + Math.sin(a) * 20 * s - 16 * s,
        x + 26 * s + Math.cos(a) * 62 * s, y - 78 * s + Math.sin(a) * 34 * s + 12 * s);
      g.stroke();
    }
  } else {
    g.fillStyle = '#6e4a2f';
    g.fillRect(x - 5 * s, y - 30 * s, 10 * s, 34 * s);
    const sway = Math.sin(time * 0.9 + tree.seed * 20) * 2;
    const blobs = [[0, -62, 40], [-30, -44, 29], [30, -46, 31], [-12, -80, 27], [16, -78, 25]];
    const greens = ['#4a8a3f', '#579c49', '#65ad54', '#71ba5f'];
    blobs.forEach(([dx, dy, r], i) => {
      g.fillStyle = greens[i % greens.length];
      g.beginPath(); g.arc(x + dx * s + sway, y + dy * s, r * s, 0, Math.PI * 2); g.fill();
    });
    g.fillStyle = 'rgba(255,240,180,0.35)';
    g.beginPath(); g.arc(x - 14 * s + sway, y - 78 * s, 16 * s, 0, Math.PI * 2); g.fill();
    if (dark > 0.35) { // fireflies in the canopy after dark
      g.fillStyle = 'rgba(255,230,140,0.9)';
      for (let i = 0; i < 3; i++) {
        const fx = x + Math.sin(time * 1.3 + tree.seed * 40 + i * 2.1) * 34 * s;
        const fy = y - 55 * s + Math.cos(time * 1.7 + i * 1.7) * 18 * s;
        g.fillRect(fx, fy, 3, 3);
      }
    }
  }
}

function drawRock(g, rock) {
  const { x, y, size: s } = rock;
  shadow(g, x + 6, y + 6, 26 * s, 9 * s);
  g.fillStyle = rock.snow ? '#aebfcc' : '#8d9299';
  g.beginPath();
  g.moveTo(x - 26 * s, y + 8 * s); g.lineTo(x - 14 * s, y - 20 * s);
  g.lineTo(x + 6 * s, y - 30 * s); g.lineTo(x + 26 * s, y - 8 * s); g.lineTo(x + 22 * s, y + 8 * s);
  g.closePath(); g.fill();
  g.fillStyle = rock.snow ? '#e8f0f4' : '#a9aeb4';
  g.beginPath();
  g.moveTo(x - 14 * s, y - 20 * s); g.lineTo(x + 6 * s, y - 30 * s); g.lineTo(x + 14 * s, y - 12 * s); g.lineTo(x - 4 * s, y - 8 * s);
  g.closePath(); g.fill();
}

function drawHouse(g, house, time, dark) {
  const { x, y, w, h, roof, wall } = house;
  shadow(g, x + 12, y + h * 0.42, w * 0.58, 16, 0.25);
  g.fillStyle = wall;
  g.fillRect(x - w / 2, y - h / 2, w, h);
  g.fillStyle = 'rgba(120,85,50,0.35)';
  g.fillRect(x - w / 2, y + h / 2 - 8, w, 8);
  // Roof with ridge and overhang.
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(x - w / 2 - 14, y - h / 2 + 4);
  g.lineTo(x, y - h / 2 - h * 0.52);
  g.lineTo(x + w / 2 + 14, y - h / 2 + 4);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.moveTo(x, y - h / 2 - h * 0.52);
  g.lineTo(x + w / 2 + 14, y - h / 2 + 4);
  g.lineTo(x + w * 0.18, y - h / 2 + 4);
  g.closePath(); g.fill();
  // Chimney with drifting smoke.
  const cx = x + w * 0.28, cy = y - h / 2 - h * 0.34;
  g.fillStyle = '#9a8d7d'; g.fillRect(cx - 7, cy - 16, 14, 26);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.35 + house.seed + i / 3) % 1;
    g.beginPath();
    g.arc(cx + t * 26, cy - 22 - t * 44, 6 + t * 11, 0, Math.PI * 2);
    g.fill();
  }
  // Door and glowing windows.
  g.fillStyle = '#6e4a2f';
  g.fillRect(x - 11, y + h / 2 - 38, 22, 38);
  g.fillStyle = '#f2c94c'; g.fillRect(x + 5, y + h / 2 - 20, 4, 4);
  const win = dark > 0.25 ? '#ffd873' : '#9fc6d8';
  g.fillStyle = win;
  g.fillRect(x - w / 2 + 12, y - 8, 18, 18);
  g.fillRect(x + w / 2 - 30, y - 8, 18, 18);
  g.strokeStyle = 'rgba(90,60,35,0.8)'; g.lineWidth = 2;
  g.strokeRect(x - w / 2 + 12, y - 8, 18, 18);
  g.strokeRect(x + w / 2 - 30, y - 8, 18, 18);
  // Flower box.
  g.fillStyle = '#e5534b';
  for (let i = 0; i < 4; i++) g.fillRect(x - w / 2 + 13 + i * 5, y + 11, 4, 4);
}

function drawPerson(g, x, y, opts) {
  const { cloak, hat, dir, walkPhase, moving, scale = 1, skin = '#f2c49b', hair = '#5a3d26' } = opts;
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 3.4 : Math.sin(walkPhase * 0.4) * 0.8;
  shadow(g, x, y + 4, 17 * scale, 6 * scale, 0.28);
  g.save();
  g.translate(x, y - bob);
  g.scale(dir * scale, scale);
  // Legs and boots.
  const stride = moving ? Math.sin(walkPhase) * 9 : 0;
  g.strokeStyle = '#4a3a2c'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -16); g.lineTo(stride, -2); g.stroke();
  g.beginPath(); g.moveTo(0, -16); g.lineTo(-stride, -2); g.stroke();
  // Cloak body.
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(-13, -14); g.quadraticCurveTo(-16, -44, -7, -54);
  g.lineTo(9, -54); g.quadraticCurveTo(16, -42, 13, -14);
  g.quadraticCurveTo(0, -8, -13, -14);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fillRect(-2, -54, 5, 40);
  // Belt and satchel.
  g.fillStyle = '#6e4a2f'; g.fillRect(-11, -30, 22, 6);
  g.fillStyle = '#8a6a42'; g.fillRect(-16, -28, 11, 13);
  // Arm.
  const swing = moving ? Math.sin(walkPhase) * 7 : 0;
  g.strokeStyle = cloak; g.lineWidth = 8;
  g.beginPath(); g.moveTo(6, -48); g.lineTo(13 + swing * 0.5, -30); g.stroke();
  g.fillStyle = skin;
  g.beginPath(); g.arc(13 + swing * 0.5, -29, 4.6, 0, Math.PI * 2); g.fill();
  // Head, hair, hat or hood.
  g.fillStyle = skin;
  g.beginPath(); g.arc(1, -63, 11, 0, Math.PI * 2); g.fill();
  if (hat === 'hood') {
    g.fillStyle = cloak;
    g.beginPath(); g.arc(0, -65, 13.5, Math.PI * 0.95, Math.PI * 2.08); g.fill();
    g.beginPath(); g.moveTo(-13, -65); g.lineTo(2, -82); g.lineTo(13, -65); g.closePath(); g.fill();
    g.fillStyle = skin;
    g.beginPath(); g.arc(3, -62, 8.6, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = hair;
    g.beginPath(); g.arc(0, -66, 11, Math.PI, Math.PI * 2); g.fill();
    g.fillStyle = '#d9bc85';
    g.beginPath(); g.ellipse(1, -70, 16, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(-8, -80, 18, 11);
  }
  g.fillStyle = '#26303c';
  g.fillRect(6, -64, 3, 3.4);
  g.restore();
}

function drawPlayer(g, state) {
  const p = state.player;
  if (p.mode === 'boat') { drawBoat(g, p.x, p.y, p.angle, state.time, true); return; }
  if (p.mode === 'horse') {
    drawHorse(g, p.x, p.y, p.dir, p.walkPhase, true, state.time);
    drawPerson(g, p.x, p.y - 34, {
      cloak: '#2e6f6a', hat: 'hood', dir: p.dir, walkPhase: p.walkPhase, moving: false, scale: 0.96,
    });
    drawSword(g, state, p.x, p.y - 34);
    return;
  }
  const blink = p.invulnerable > 0 && Math.floor(state.time * 14) % 2 === 0;
  if (!blink) {
    drawPerson(g, p.x, p.y, {
      cloak: '#2e6f6a', hat: 'hood', dir: p.dir, walkPhase: p.walkPhase, moving: p.moving,
    });
    // Amber scarf, the Warden's mark.
    g.strokeStyle = '#f28c3d'; g.lineWidth = 6; g.lineCap = 'round';
    const flutter = Math.sin(state.time * 6) * 4 - (p.moving ? 8 : 0);
    g.beginPath();
    g.moveTo(p.x - p.dir * 4, p.y - 56);
    g.quadraticCurveTo(p.x - p.dir * 22, p.y - 50 + flutter, p.x - p.dir * 34, p.y - 40 + flutter * 1.6);
    g.stroke();
    drawSword(g, state, p.x, p.y);
    // Lantern in the off hand, glowing after dark.
    const lx = p.x - p.dir * 17, ly = p.y - 30 + Math.sin(state.time * 3) * 2;
    g.fillStyle = '#3a3f47'; g.fillRect(lx - 6, ly - 9, 12, 17);
    g.fillStyle = '#ffd873'; g.fillRect(lx - 4, ly - 6, 8, 11);
  }
}

function drawSword(g, state, x, y) {
  const p = state.player;
  const swing = p.swingT > 0 ? (0.22 - p.swingT) / 0.22 : 0;
  const base = p.aimAngle;
  const angle = p.swingT > 0 ? base - 1.5 + swing * 2.6 : base + 0.7;
  const hx = x + Math.cos(angle) * 16, hy = y - 34 + Math.sin(angle) * 10;
  if (p.swingT > 0) {
    g.strokeStyle = 'rgba(220,240,255,0.55)'; g.lineWidth = 13; g.lineCap = 'round';
    g.beginPath(); g.arc(x, y - 32, 58, base - 1.4, base - 1.4 + swing * 2.6); g.stroke();
  }
  g.strokeStyle = '#dfe7ee'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(hx, hy);
  g.lineTo(hx + Math.cos(angle) * 42, hy + Math.sin(angle) * 42); g.stroke();
  g.strokeStyle = '#f2c94c'; g.lineWidth = 4;
  g.beginPath();
  g.moveTo(hx + Math.cos(angle + 1.57) * 8, hy + Math.sin(angle + 1.57) * 8);
  g.lineTo(hx - Math.cos(angle + 1.57) * 8, hy - Math.sin(angle + 1.57) * 8);
  g.stroke();
}

function drawHorse(g, x, y, dir, phase, ridden, time) {
  const gallop = ridden ? Math.abs(Math.sin(phase)) * 5 : 0;
  shadow(g, x, y + 6, 46, 12, 0.3);
  g.save();
  g.translate(x, y - gallop);
  g.scale(dir, 1);
  // Legs.
  g.strokeStyle = '#7a4a2e'; g.lineWidth = 9; g.lineCap = 'round';
  const legs = [[-30, 0], [-18, Math.PI], [24, Math.PI], [36, 0]];
  for (const [lx, off] of legs) {
    const stride = ridden ? Math.sin(phase + off) * 20 : 0;
    g.beginPath(); g.moveTo(lx, -34); g.lineTo(lx + stride, -2); g.stroke();
  }
  // Body.
  g.fillStyle = '#96603a';
  g.beginPath(); g.ellipse(0, -46, 48, 24, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,230,200,0.25)';
  g.beginPath(); g.ellipse(-4, -56, 36, 13, 0, 0, Math.PI * 2); g.fill();
  // Neck and head.
  g.fillStyle = '#96603a';
  g.beginPath();
  g.moveTo(34, -58); g.lineTo(66, -92); g.lineTo(84, -84); g.lineTo(52, -40); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(80, -86, 19, 11, 0.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5a3a22';
  g.beginPath(); g.moveTo(62, -96); g.lineTo(68, -110); g.lineTo(74, -94); g.closePath(); g.fill();
  // Mane and tail.
  g.strokeStyle = '#4a2e1a'; g.lineWidth = 10;
  g.beginPath(); g.moveTo(64, -98); g.quadraticCurveTo(40, -78, 34, -52); g.stroke();
  g.lineWidth = 9;
  g.beginPath(); g.moveTo(-46, -56);
  g.quadraticCurveTo(-66, -36 + Math.sin(time * 3) * 5, -60, -12); g.stroke();
  // Saddle and blanket.
  g.fillStyle = '#2e6f6a'; g.fillRect(-20, -70, 42, 22);
  g.fillStyle = '#f2c94c'; g.fillRect(-20, -52, 42, 5);
  g.fillStyle = '#6e4a2f';
  g.beginPath(); g.ellipse(0, -70, 19, 9, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#26303c'; g.fillRect(76, -92, 4, 4);
  g.restore();
}

function drawBoat(g, x, y, angle, time, occupied) {
  const bob = Math.sin(time * 2.2) * 3;
  g.save();
  g.translate(x, y + bob);
  g.rotate(Math.cos(angle) < 0 ? 0.06 : -0.06);
  g.scale(Math.cos(angle) < 0 ? -1 : 1, 1);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.ellipse(0, 16, 58, 10, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7a4a2e';
  g.beginPath();
  g.moveTo(-52, -6); g.lineTo(52, -6); g.lineTo(38, 16); g.lineTo(-38, 16); g.closePath(); g.fill();
  g.fillStyle = '#96603a'; g.fillRect(-52, -12, 104, 8);
  g.strokeStyle = '#5a3a22'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(0, -86); g.stroke();
  g.fillStyle = '#f3e5c3';
  g.beginPath(); g.moveTo(3, -84); g.lineTo(3, -16); g.lineTo(44, -16); g.closePath(); g.fill();
  g.fillStyle = '#e5534b';
  g.beginPath(); g.moveTo(0, -86); g.lineTo(26, -80); g.lineTo(0, -74); g.closePath(); g.fill();
  g.restore();
  if (occupied) {
    drawPerson(g, x - 14, y - 2 + bob, { cloak: '#2e6f6a', hat: 'hood', dir: Math.cos(angle) < 0 ? -1 : 1, walkPhase: 0, moving: false, scale: 0.92 });
  }
}

function drawEnemy(g, e, time) {
  if (!e.alive) return;
  const flash = e.hurt > 0;
  shadow(g, e.x, e.y + 4, 24, 8, 0.3);
  if (e.kind === 'slime') {
    const squash = 1 + Math.sin(e.phase * 2) * 0.14;
    g.fillStyle = flash ? '#ffffff' : '#58c472';
    g.beginPath(); g.ellipse(e.x, e.y - 16 * squash, 27, 21 * squash, 0, Math.PI, 0); g.fill();
    g.fillRect(e.x - 27, e.y - 16 * squash, 54, 14);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(e.x - 10, e.y - 30 * squash, 9, 6, -0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1e3a26';
    g.fillRect(e.x - 11, e.y - 24, 5, 7); g.fillRect(e.x + 7, e.y - 24, 5, 7);
  } else if (e.kind === 'wolf') {
    g.save(); g.translate(e.x, e.y); g.scale(e.dir || 1, 1);
    g.strokeStyle = flash ? '#fff' : '#5d6672'; g.lineWidth = 8; g.lineCap = 'round';
    for (const [lx, off] of [[-22, 0], [-12, 3], [16, 3], [26, 0]]) {
      g.beginPath(); g.moveTo(lx, -26); g.lineTo(lx + Math.sin(e.phase * 2 + off) * 12, -2); g.stroke();
    }
    g.fillStyle = flash ? '#fff' : '#6e7885';
    g.beginPath(); g.ellipse(0, -36, 36, 18, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(40, -48, 17, 12, 0.35, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(28, -58); g.lineTo(34, -72); g.lineTo(40, -56); g.closePath(); g.fill();
    g.strokeStyle = flash ? '#fff' : '#6e7885'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(-34, -42); g.quadraticCurveTo(-54, -30, -50, -14); g.stroke();
    g.fillStyle = '#e5534b'; g.fillRect(44, -52, 4, 4);
    g.restore();
  } else if (e.kind === 'wisp') {
    const hover = Math.sin(time * 3 + e.phase) * 8;
    const glow = g.createRadialGradient(e.x, e.y - 34 + hover, 2, e.x, e.y - 34 + hover, 46);
    glow.addColorStop(0, 'rgba(150,240,255,0.95)');
    glow.addColorStop(0.4, 'rgba(90,180,255,0.55)');
    glow.addColorStop(1, 'rgba(90,180,255,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(e.x, e.y - 34 + hover, 46, 0, Math.PI * 2); g.fill();
    g.fillStyle = flash ? '#fff' : '#c8f4ff';
    g.beginPath(); g.arc(e.x, e.y - 34 + hover, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#14405e';
    g.fillRect(e.x - 8, e.y - 38 + hover, 4, 6); g.fillRect(e.x + 5, e.y - 38 + hover, 4, 6);
    g.strokeStyle = 'rgba(150,240,255,0.7)'; g.lineWidth = 4;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(e.x + i * 10, e.y - 20 + hover);
      g.quadraticCurveTo(e.x + i * 14 + Math.sin(time * 5 + i) * 6, e.y - 4 + hover, e.x + i * 8, e.y + 8 + hover);
      g.stroke();
    }
  } else { // scorpion
    g.save(); g.translate(e.x, e.y); g.scale(e.dir || 1, 1);
    g.strokeStyle = flash ? '#fff' : '#8a5a2e'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(-8 + i * 12, -14); g.lineTo(-20 + i * 14, 0); g.stroke();
      g.beginPath(); g.moveTo(-8 + i * 12, -14); g.lineTo(-2 + i * 14, 2); g.stroke();
    }
    g.fillStyle = flash ? '#fff' : '#a06a35';
    g.beginPath(); g.ellipse(0, -20, 32, 15, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(36, -24, 13, 10, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = flash ? '#fff' : '#a06a35'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(-30, -24); g.quadraticCurveTo(-58, -52, -40, -74); g.stroke();
    g.fillStyle = '#e5534b';
    g.beginPath(); g.arc(-38, -76, 8, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  if (e.hp < e.maxHp) {
    g.fillStyle = 'rgba(20,25,35,0.7)'; g.fillRect(e.x - 26, e.y - 86, 52, 7);
    g.fillStyle = '#e5534b'; g.fillRect(e.x - 25, e.y - 85, 50 * clamp(e.hp / e.maxHp, 0, 1), 5);
  }
}

function drawLandmark(g, landmark, state) {
  const { x, y, kind } = landmark;
  const time = state.time, dark = state.darkness;
  shadow(g, x + 16, y + 10, 70, 18, 0.25);
  if (kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? '#e8e2d2' : '#c94f42';
      const w = 62 - i * 6;
      g.fillRect(x - w / 2, y - 40 - i * 44, w, 44);
    }
    g.fillStyle = '#33404f'; g.fillRect(x - 26, y - 292, 52, 34);
    const lit = state.questIndex >= 3;
    g.fillStyle = lit || dark > 0.3 ? '#ffd873' : '#9fc6d8';
    g.fillRect(x - 17, y - 286, 34, 22);
    g.fillStyle = '#26303c';
    g.beginPath(); g.moveTo(x - 34, y - 292); g.lineTo(x, y - 332); g.lineTo(x + 34, y - 292); g.closePath(); g.fill();
    if (dark > 0.2 || lit) {
      const a = time * 0.45;
      const grad = g.createLinearGradient(x, y - 275, x + Math.cos(a) * 560, y - 275 + Math.sin(a) * 160);
      grad.addColorStop(0, 'rgba(255,216,115,0.5)'); grad.addColorStop(1, 'rgba(255,216,115,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x, y - 275);
      g.lineTo(x + Math.cos(a) * 560, y - 275 + Math.sin(a) * 160 - 60);
      g.lineTo(x + Math.cos(a) * 560, y - 275 + Math.sin(a) * 160 + 60);
      g.closePath(); g.fill();
    }
    g.fillStyle = '#6e4a2f'; g.fillRect(x - 13, y - 42, 26, 42);
  } else if (kind === 'windmill') {
    g.fillStyle = '#e6d3ac';
    g.beginPath(); g.moveTo(x - 46, y + 6); g.lineTo(x - 28, y - 190); g.lineTo(x + 28, y - 190); g.lineTo(x + 46, y + 6); g.closePath(); g.fill();
    g.fillStyle = '#b5542f';
    g.beginPath(); g.moveTo(x - 38, y - 188); g.lineTo(x, y - 238); g.lineTo(x + 38, y - 188); g.closePath(); g.fill();
    g.fillStyle = '#6e4a2f'; g.fillRect(x - 13, y - 44, 26, 50);
    g.fillStyle = dark > 0.25 ? '#ffd873' : '#9fc6d8';
    g.fillRect(x - 10, y - 140, 20, 24); g.fillRect(x - 10, y - 96, 20, 24);
    const spin = state.windmillAngle;
    g.save(); g.translate(x, y - 196); g.rotate(spin);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.strokeStyle = '#6e4a2f'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -128); g.stroke();
      g.fillStyle = 'rgba(243,229,195,0.92)';
      g.fillRect(3, -128, 34, 92);
      g.strokeStyle = 'rgba(120,90,55,0.6)'; g.lineWidth = 2;
      g.strokeRect(3, -128, 34, 92);
    }
    g.restore();
    g.fillStyle = '#33404f';
    g.beginPath(); g.arc(x, y - 196, 11, 0, Math.PI * 2); g.fill();
  } else if (kind === 'castle') {
    g.fillStyle = '#b9c0c9'; g.fillRect(x - 120, y - 150, 240, 156);
    g.fillStyle = '#a7b0ba';
    for (let i = 0; i < 8; i++) g.fillRect(x - 120 + i * 31, y - 172, 20, 26);
    for (const dx of [-128, 128]) {
      g.fillStyle = '#c3cad2'; g.fillRect(x + dx - 34, y - 238, 68, 244);
      g.fillStyle = '#38618c';
      g.beginPath(); g.moveTo(x + dx - 44, y - 238); g.lineTo(x + dx, y - 306); g.lineTo(x + dx + 44, y - 238); g.closePath(); g.fill();
      g.fillStyle = '#e5534b';
      const wave = Math.sin(time * 4 + dx) * 5;
      g.beginPath(); g.moveTo(x + dx, y - 306); g.lineTo(x + dx + 40, y - 296 + wave); g.lineTo(x + dx, y - 286); g.closePath(); g.fill();
    }
    g.fillStyle = '#33404f';
    g.beginPath(); g.arc(x, y + 4, 34, Math.PI, 0); g.fillRect(x - 34, y - 60, 68, 64); g.fill();
    g.fillStyle = dark > 0.25 ? '#ffd873' : '#7fa8c0';
    for (const [dx, dy] of [[-80, -110], [-40, -80], [44, -110], [82, -76], [0, -128]]) g.fillRect(x + dx - 8, y + dy, 16, 26);
  } else if (kind === 'spire') {
    const pulse = 0.75 + Math.sin(time * 2) * 0.25;
    const glow = g.createRadialGradient(x, y - 150, 10, x, y - 150, 230);
    glow.addColorStop(0, `rgba(140,230,255,${0.5 * pulse})`);
    glow.addColorStop(1, 'rgba(140,230,255,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(x, y - 150, 230, 0, Math.PI * 2); g.fill();
    const shards = [[0, 300, 54], [-64, 190, 36], [66, 215, 40], [-110, 110, 26], [112, 96, 24]];
    for (const [dx, h, w] of shards) {
      g.fillStyle = '#7fd4e8';
      g.beginPath();
      g.moveTo(x + dx - w / 2, y + 8); g.lineTo(x + dx, y - h); g.lineTo(x + dx + w / 2, y + 8);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.moveTo(x + dx, y - h); g.lineTo(x + dx + w / 2, y + 8); g.lineTo(x + dx + w * 0.12, y + 8);
      g.closePath(); g.fill();
    }
    g.fillStyle = '#5d8a96';
    g.beginPath(); g.ellipse(x, y + 10, 130, 26, 0, 0, Math.PI * 2); g.fill();
  } else if (kind === 'eldertree') {
    g.fillStyle = '#5a3d26';
    g.beginPath();
    g.moveTo(x - 34, y + 10); g.quadraticCurveTo(x - 18, y - 130, x - 44, y - 210);
    g.lineTo(x - 16, y - 216); g.quadraticCurveTo(x, y - 150, x + 16, y - 220);
    g.lineTo(x + 46, y - 206); g.quadraticCurveTo(x + 20, y - 120, x + 36, y + 10);
    g.closePath(); g.fill();
    const blobs = [[0, -290, 118], [-108, -238, 82], [108, -242, 86], [-52, -336, 78], [58, -332, 80], [0, -220, 92]];
    const greens = ['#3f7d3c', '#4a8a3f', '#579c49', '#65ad54'];
    blobs.forEach(([dx, dy, r], i) => {
      g.fillStyle = greens[i % greens.length];
      g.beginPath(); g.arc(x + dx + Math.sin(time * 0.6 + i) * 3, y + dy, r, 0, Math.PI * 2); g.fill();
    });
    g.fillStyle = 'rgba(255,230,140,0.95)';
    for (let i = 0; i < 16; i++) {
      const fx = x + Math.sin(time * 0.9 + i * 2.4) * 150;
      const fy = y - 250 + Math.cos(time * 1.2 + i * 1.9) * 80;
      g.fillRect(fx, fy, 4, 4);
    }
    // Swing and lanterns hanging from the boughs.
    g.strokeStyle = '#6e4a2f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x - 96, y - 220); g.lineTo(x - 96, y - 130); g.stroke();
    g.fillStyle = '#8a6a42'; g.fillRect(x - 118, y - 130, 44, 8);
  } else if (kind === 'observatory') {
    g.fillStyle = '#cfd6dd'; g.fillRect(x - 78, y - 120, 156, 126);
    g.fillStyle = '#38618c';
    g.beginPath(); g.arc(x, y - 120, 82, Math.PI, 0); g.fill();
    g.fillStyle = '#26303c'; g.fillRect(x - 10, y - 206, 34, 66);
    g.save(); g.translate(x + 26, y - 196); g.rotate(-0.6);
    g.fillStyle = '#b5542f'; g.fillRect(0, -11, 104, 22);
    g.fillStyle = '#f2c94c'; g.fillRect(96, -13, 12, 26);
    g.restore();
    g.fillStyle = '#6e4a2f'; g.fillRect(x - 14, y - 48, 28, 54);
    g.fillStyle = dark > 0.25 ? '#ffd873' : '#9fc6d8';
    g.fillRect(x - 58, y - 88, 22, 28); g.fillRect(x + 38, y - 88, 22, 28);
  } else if (kind === 'ruins') {
    g.fillStyle = '#c9bda6';
    for (const [dx, h] of [[-110, 150], [-38, 196], [38, 120], [110, 168]]) {
      g.fillRect(x + dx - 17, y - h, 34, h + 6);
      g.fillStyle = '#b7a88f'; g.fillRect(x + dx - 22, y - h - 12, 44, 14);
      g.fillStyle = '#c9bda6';
    }
    g.fillRect(x - 132, y - 212, 190, 20);
    g.fillStyle = '#8a9a6a';
    for (let i = 0; i < 12; i++) g.fillRect(x - 130 + i * 23, y - 196 + Math.sin(i * 2.2) * 8, 7, 26);
    g.fillStyle = '#b7a88f';
    g.save(); g.translate(x + 74, y + 16); g.rotate(0.5); g.fillRect(-34, -12, 68, 24); g.restore();
  } else if (kind === 'stones') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const sx = x + Math.cos(a) * 104, sy = y + Math.sin(a) * 72;
      shadow(g, sx + 6, sy + 6, 24, 8);
      g.fillStyle = i % 2 ? '#9aa1a8' : '#878f97';
      g.beginPath();
      g.moveTo(sx - 18, sy + 6); g.lineTo(sx - 12, sy - 72 - (i % 3) * 12);
      g.lineTo(sx + 12, sy - 78 - (i % 3) * 12); g.lineTo(sx + 18, sy + 6);
      g.closePath(); g.fill();
    }
    const glow = g.createRadialGradient(x, y - 30, 4, x, y - 30, 90);
    glow.addColorStop(0, 'rgba(255,216,115,0.5)'); glow.addColorStop(1, 'rgba(255,216,115,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(x, y - 30, 90, 0, Math.PI * 2); g.fill();
  }
}

function drawBeacon(g, beacon, lit, time) {
  const { x, y } = beacon;
  shadow(g, x + 8, y + 8, 36, 11);
  g.fillStyle = '#8d9299';
  g.beginPath(); g.moveTo(x - 30, y + 8); g.lineTo(x - 16, y - 64); g.lineTo(x + 16, y - 64); g.lineTo(x + 30, y + 8); g.closePath(); g.fill();
  g.fillStyle = '#33404f'; g.fillRect(x - 24, y - 92, 48, 30);
  if (lit) {
    const flame = Math.sin(time * 9 + x) * 5;
    const glow = g.createRadialGradient(x, y - 104, 4, x, y - 104, 130);
    glow.addColorStop(0, 'rgba(255,170,70,0.85)'); glow.addColorStop(1, 'rgba(255,170,70,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(x, y - 104, 130, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ff8a3d';
    g.beginPath();
    g.moveTo(x - 17, y - 88); g.quadraticCurveTo(x - 6, y - 128 + flame, x, y - 142 + flame);
    g.quadraticCurveTo(x + 8, y - 124, x + 17, y - 88);
    g.closePath(); g.fill();
    g.fillStyle = '#ffd873';
    g.beginPath(); g.ellipse(x, y - 100, 9, 17 + flame * 0.4, 0, 0, Math.PI * 2); g.fill();
    // Light pillar so a lit beacon reads across the vale.
    const grad = g.createLinearGradient(0, y - 420, 0, y - 100);
    grad.addColorStop(0, 'rgba(255,190,90,0)'); grad.addColorStop(1, 'rgba(255,190,90,0.35)');
    g.fillStyle = grad; g.fillRect(x - 13, y - 420, 26, 320);
  } else {
    g.fillStyle = '#5d6672';
    g.beginPath(); g.ellipse(x, y - 92, 17, 8, 0, 0, Math.PI * 2); g.fill();
  }
}

export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const overlay = document.createElement('canvas');
  overlay.width = VIEW.width; overlay.height = VIEW.height;
  const og = overlay.getContext('2d');

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    // Full-bleed at any window shape: logical width stays 1280 and the
    // logical height follows the window, so there are no letterbox bars.
    view.scale = canvas.width / VIEW.width;
    VIEW.height = clamp(Math.round(canvas.height / view.scale), 500, 920);
    view.x = 0;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
    if (overlay.height !== VIEW.height) overlay.height = VIEW.height;
  }
  resize();
  window.addEventListener('resize', resize);

  function draw(state) {
    const { world, cam, player, time, darkness } = state;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#101820';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    g.save();
    g.beginPath(); g.rect(0, 0, VIEW.width, VIEW.height); g.clip();
    const zoom = cam.zoom;
    const vw = VIEW.width / zoom, vh = VIEW.height / zoom;
    const left = cam.x - vw / 2, top = cam.y - vh / 2;
    g.translate(VIEW.width / 2, VIEW.height / 2);
    g.scale(zoom, zoom);
    g.translate(-cam.x, -cam.y);
    const onScreen = (x, y, pad = 260) => x > left - pad && x < left + vw + pad && y > top - pad && y < top + vh + pad;

    // Terrain.
    g.drawImage(world.terrain,
      left * TERRAIN_SCALE, top * TERRAIN_SCALE, vw * TERRAIN_SCALE, vh * TERRAIN_SCALE,
      left, top, vw, vh);
    // Beyond-the-edge sea/land fill.
    g.fillStyle = '#2f7fa8';
    if (top + vh > WORLD.height) g.fillRect(left, WORLD.height, vw, top + vh - WORLD.height);
    if (left < 0) { g.fillStyle = '#79b657'; g.fillRect(left, top, -left, vh); }

    // Animated water sparkle on lake and sea.
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const wx = LAKE.x + Math.sin(i * 12.9898) * LAKE.rx * 0.85;
      const wy = LAKE.y + Math.cos(i * 7.233) * LAKE.ry * 0.8 + Math.sin(time * 1.4 + i) * 6;
      if (!onScreen(wx, wy, 60)) continue;
      g.beginPath(); g.moveTo(wx - 22, wy); g.lineTo(wx + 22, wy); g.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const wx = left + ((i * 173 + time * 26) % (vw + 120));
      const wy = SEA_Y + 70 + (i % 5) * 56;
      if (wy < top || wy > top + vh) continue;
      g.beginPath(); g.moveTo(wx - 30, wy); g.lineTo(wx + 30, wy); g.stroke();
    }

    // Mountain peaks.
    for (const peak of PEAKS) {
      if (!onScreen(peak.x, peak.y, 320)) continue;
      const s = peak.s;
      g.fillStyle = '#8fa3b5';
      g.beginPath();
      g.moveTo(peak.x - s, peak.y + s * 0.62);
      g.lineTo(peak.x, peak.y - s * 0.72);
      g.lineTo(peak.x + s, peak.y + s * 0.62);
      g.closePath(); g.fill();
      g.fillStyle = '#7b93a8';
      g.beginPath();
      g.moveTo(peak.x, peak.y - s * 0.72);
      g.lineTo(peak.x + s, peak.y + s * 0.62);
      g.lineTo(peak.x + s * 0.22, peak.y + s * 0.62);
      g.closePath(); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(peak.x - s * 0.3, peak.y - s * 0.32);
      g.lineTo(peak.x, peak.y - s * 0.72);
      g.lineTo(peak.x + s * 0.3, peak.y - s * 0.32);
      g.lineTo(peak.x + s * 0.12, peak.y - s * 0.2);
      g.lineTo(peak.x, peak.y - s * 0.3);
      g.lineTo(peak.x - s * 0.14, peak.y - s * 0.18);
      g.closePath(); g.fill();
    }

    // Flowers.
    for (const f of world.flowers) {
      if (!onScreen(f.x, f.y, 30)) continue;
      g.fillStyle = FLOWER_COLORS[f.hue];
      g.fillRect(f.x - 3, f.y - 3, 6, 6);
      g.fillStyle = '#fff3b0'; g.fillRect(f.x - 1, f.y - 1, 2, 2);
    }

    // Docks and moored boats.
    for (const dock of DOCKS) {
      if (!onScreen(dock.x, dock.y, 220)) continue;
      g.fillStyle = '#8a6a42';
      for (let i = 0; i < 6; i++) g.fillRect(dock.x - 60 + i * 21, dock.y - 10, 17, 74);
      g.fillStyle = '#6e4a2f'; g.fillRect(dock.x - 66, dock.y - 16, 132, 10);
      if (player.mode !== 'boat') drawBoat(g, dock.x + 96, dock.y + 44, 0, time, false);
    }

    // The gold route to the current objective.
    const target = questTarget(state);
    if (target && state.screen === 'play') {
      g.strokeStyle = 'rgba(242,201,76,0.85)';
      g.lineWidth = 5; g.setLineDash([16, 14]); g.lineDashOffset = -time * 42;
      g.beginPath(); g.moveTo(player.x, player.y - 10); g.lineTo(target.x, target.y - 10); g.stroke();
      g.setLineDash([]);
      if (onScreen(target.x, target.y, 80)) {
        const pulse = 1 + Math.sin(time * 4) * 0.16;
        g.strokeStyle = '#f2c94c'; g.lineWidth = 5;
        g.beginPath(); g.ellipse(target.x, target.y + 8, 44 * pulse, 16 * pulse, 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#f2c94c';
        const bobY = target.y - 128 + Math.sin(time * 3.4) * 9;
        g.beginPath();
        g.moveTo(target.x - 17, bobY); g.lineTo(target.x + 17, bobY); g.lineTo(target.x, bobY + 30);
        g.closePath(); g.fill();
        g.fillStyle = '#1c2430';
        g.font = 'bold 24px Georgia, serif'; g.textAlign = 'center';
        g.fillText('!', target.x, bobY - 8);
      }
    }

    // Pickups and chests.
    for (const pickup of world.pickups) {
      if (pickup.taken || !onScreen(pickup.x, pickup.y, 60)) continue;
      const bob = Math.sin(time * 3 + pickup.x * 0.01) * 5;
      if (pickup.kind === 'shard') {
        const glow = g.createRadialGradient(pickup.x, pickup.y - 26 + bob, 2, pickup.x, pickup.y - 26 + bob, 44);
        glow.addColorStop(0, 'rgba(255,216,115,0.9)'); glow.addColorStop(1, 'rgba(255,216,115,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(pickup.x, pickup.y - 26 + bob, 44, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd873';
        g.beginPath();
        g.moveTo(pickup.x, pickup.y - 48 + bob);
        g.lineTo(pickup.x + 13, pickup.y - 24 + bob);
        g.lineTo(pickup.x, pickup.y - 4 + bob);
        g.lineTo(pickup.x - 13, pickup.y - 24 + bob);
        g.closePath(); g.fill();
        g.fillStyle = '#fff6d8';
        g.beginPath();
        g.moveTo(pickup.x, pickup.y - 48 + bob);
        g.lineTo(pickup.x + 13, pickup.y - 24 + bob);
        g.lineTo(pickup.x, pickup.y - 24 + bob);
        g.closePath(); g.fill();
      } else {
        g.strokeStyle = '#4a8a3f'; g.lineWidth = 4; g.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          g.beginPath(); g.moveTo(pickup.x, pickup.y);
          g.quadraticCurveTo(pickup.x + i * 12, pickup.y - 16, pickup.x + i * 16, pickup.y - 26 + bob * 0.4);
          g.stroke();
        }
        g.fillStyle = '#b39ddb';
        g.beginPath(); g.arc(pickup.x, pickup.y - 28 + bob * 0.4, 7, 0, Math.PI * 2); g.fill();
      }
    }
    for (const chest of world.chests) {
      if (!onScreen(chest.x, chest.y, 80)) continue;
      shadow(g, chest.x, chest.y + 8, 34, 10);
      g.fillStyle = '#7a4a2e'; g.fillRect(chest.x - 30, chest.y - 24, 60, 34);
      g.fillStyle = chest.opened ? '#5a3a22' : '#96603a';
      g.beginPath(); g.arc(chest.x, chest.y - 24, 30, Math.PI, 0); g.fill();
      g.fillStyle = '#f2c94c'; g.fillRect(chest.x - 7, chest.y - 30, 14, 18);
      if (!chest.opened) {
        g.fillStyle = 'rgba(255,230,150,0.9)';
        g.fillRect(chest.x + Math.sin(time * 4) * 20, chest.y - 44 + Math.cos(time * 3) * 5, 4, 4);
      }
    }
    if (state.questIndex === 4 && !state.hasGear) {
      const gx = 1780, gy = 1920;
      if (onScreen(gx, gy, 80)) {
        g.save(); g.translate(gx, gy - 18 + Math.sin(time * 3) * 4); g.rotate(time * 0.8);
        g.fillStyle = '#c9973f';
        for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-6, -30, 12, 16); }
        g.beginPath(); g.arc(0, 0, 21, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#79b657';
        g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    }

    // Depth-sorted world: trees, rocks, houses, landmarks, people, beasts.
    const drawables = [];
    for (const t of world.trees) if (onScreen(t.x, t.y, 200)) drawables.push({ y: t.y, draw: () => drawTree(g, t, time, darkness) });
    for (const r of world.rocks) if (onScreen(r.x, r.y, 120)) drawables.push({ y: r.y, draw: () => drawRock(g, r) });
    for (const h of world.houses) if (onScreen(h.x, h.y, 260)) drawables.push({ y: h.y + h.h / 2, draw: () => drawHouse(g, h, time, darkness) });
    for (const l of LANDMARKS) if (l.kind !== 'lake' && onScreen(l.x, l.y, 560)) drawables.push({ y: l.y + 8, draw: () => drawLandmark(g, l, state) });
    for (const b of BEACONS) if (onScreen(b.x, b.y, 300)) drawables.push({ y: b.y, draw: () => drawBeacon(g, b, state.beaconsLit.includes(b.id), time) });
    for (const npc of state.npcs) if (onScreen(npc.x, npc.y, 120)) {
      drawables.push({ y: npc.y, draw: () => {
        drawPerson(g, npc.x, npc.y, { cloak: npc.cloak, hat: npc.hat, dir: npc.dir, walkPhase: npc.walkPhase, moving: true, scale: 0.94 });
        if (dist(npc.x, npc.y, player.x, player.y) < 300) {
          g.font = '600 17px system-ui, sans-serif'; g.textAlign = 'center';
          g.fillStyle = 'rgba(18,24,34,0.72)';
          const w = g.measureText(npc.name).width + 18;
          g.beginPath(); g.roundRect(npc.x - w / 2, npc.y - 112, w, 26, 8); g.fill();
          g.fillStyle = '#f7efdb'; g.fillText(npc.name, npc.x, npc.y - 93);
        }
      } });
    }
    for (const a of state.animals) if (onScreen(a.x, a.y, 120)) {
      drawables.push({ y: a.y, draw: () => drawAnimal(g, a, time) });
    }
    for (const e of state.enemies) if (e.alive && onScreen(e.x, e.y, 160)) {
      drawables.push({ y: e.y, draw: () => drawEnemy(g, e, time) });
    }
    if (player.mode !== 'horse' && onScreen(state.horse.x, state.horse.y, 200)) {
      drawables.push({ y: state.horse.y, draw: () => drawHorse(g, state.horse.x, state.horse.y, state.horse.dir, 0, false, time) });
    }
    drawables.push({ y: player.y + 2, draw: () => drawPlayer(g, state) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    // Particles and floating text.
    for (const p of state.particles) {
      g.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    g.font = 'bold 21px system-ui, sans-serif'; g.textAlign = 'center';
    for (const f of state.floaters) {
      g.globalAlpha = clamp(f.life, 0, 1);
      g.fillStyle = 'rgba(18,24,34,0.8)';
      g.fillText(f.text, f.x + 2, f.y + 2);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x, f.y);
    }
    g.globalAlpha = 1;

    // Drifting cloud shadows.
    g.fillStyle = 'rgba(30,50,70,0.13)';
    for (let i = 0; i < 6; i++) {
      const cx = left + ((i * 613 + time * 24) % (vw + 700)) - 350;
      const cy = top + ((i * 389) % Math.max(1, vh));
      g.beginPath(); g.ellipse(cx, cy, 240, 74, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(cx + 130, cy + 26, 170, 56, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();

    // Day-night tint with lantern light punched through.
    if (darkness > 0.02) {
      og.clearRect(0, 0, VIEW.width, VIEW.height);
      og.fillStyle = state.dusk > 0.4
        ? `rgba(70,40,80,${darkness * 0.55})`
        : `rgba(12,20,48,${darkness})`;
      og.fillRect(0, 0, VIEW.width, VIEW.height);
      og.globalCompositeOperation = 'destination-out';
      const punch = (wx, wy, radius, strength) => {
        const sx = (wx - cam.x) * zoom + VIEW.width / 2;
        const sy = (wy - cam.y) * zoom + VIEW.height / 2;
        if (sx < -radius || sx > VIEW.width + radius || sy < -radius || sy > VIEW.height + radius) return;
        const grad = og.createRadialGradient(sx, sy, 8, sx, sy, radius);
        grad.addColorStop(0, `rgba(0,0,0,${strength})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        og.fillStyle = grad;
        og.beginPath(); og.arc(sx, sy, radius, 0, Math.PI * 2); og.fill();
      };
      punch(player.x, player.y - 30, 300, 0.95);
      for (const b of BEACONS) if (state.beaconsLit.includes(b.id)) punch(b.x, b.y - 100, 320, 0.9);
      punch(660, 3260 - 275, 380, 0.85);
      punch(3180, 1620 - 150, 340, 0.7);
      og.globalCompositeOperation = 'source-over';
      g.drawImage(overlay, 0, 0);
      // Stars.
      if (darkness > 0.4) {
        g.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 70; i++) {
          const sx = (i * 197.3) % VIEW.width, sy = (i * 113.7) % (VIEW.height * 0.6);
          const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
          g.globalAlpha = tw * (darkness - 0.35);
          g.fillRect(sx, sy, 2.4, 2.4);
        }
        g.globalAlpha = 1;
      }
    }
    // Rain.
    if (state.weather === 'rain') {
      g.strokeStyle = 'rgba(190,220,245,0.55)'; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 130; i++) {
        const rx = (i * 173.3 + time * 260) % (VIEW.width + 80) - 40;
        const ry = (i * 269.7 + time * 780) % (VIEW.height + 60) - 30;
        g.moveTo(rx, ry); g.lineTo(rx - 7, ry + 22);
      }
      g.stroke();
      g.fillStyle = 'rgba(40,60,90,0.16)';
      g.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    // Soft vignette.
    const vig = g.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.52, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.98);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(8,12,20,0.34)');
    g.fillStyle = vig;
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  return { draw, view };
}

function drawAnimal(g, a, time) {
  if (a.kind === 'sheep') {
    shadow(g, a.x, a.y + 3, 24, 8, 0.25);
    g.fillStyle = '#4a3a2c';
    g.fillRect(a.x - 14, a.y - 12, 6, 13); g.fillRect(a.x + 9, a.y - 12, 6, 13);
    g.fillStyle = '#f2ede0';
    for (const [dx, dy, r] of [[0, -24, 20], [-16, -19, 14], [16, -19, 14], [0, -34, 15]]) {
      g.beginPath(); g.arc(a.x + dx, a.y + dy, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#4a3a2c';
    g.beginPath(); g.ellipse(a.x + a.dir * 26, a.y - 24, 10, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.fillRect(a.x + a.dir * 29, a.y - 27, 3, 3);
  } else if (a.kind === 'rabbit') {
    const hop = Math.abs(Math.sin(a.phase * 2.4)) * 9;
    shadow(g, a.x, a.y + 3, 15, 5, 0.25);
    g.fillStyle = '#c9bda6';
    g.beginPath(); g.ellipse(a.x, a.y - 11 - hop, 16, 11, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(a.x + a.dir * 15, a.y - 17 - hop, 8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9bda6'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(a.x + a.dir * 13, a.y - 23 - hop); g.lineTo(a.x + a.dir * 9, a.y - 40 - hop); g.stroke();
    g.beginPath(); g.moveTo(a.x + a.dir * 18, a.y - 23 - hop); g.lineTo(a.x + a.dir * 18, a.y - 41 - hop); g.stroke();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(a.x - a.dir * 16, a.y - 13 - hop, 6, 0, Math.PI * 2); g.fill();
  } else { // gull, circling above water
    const flap = Math.sin(a.phase * 2.2) * 12;
    g.strokeStyle = '#f4f6f8'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(a.x - 24, a.y - 46 - flap);
    g.quadraticCurveTo(a.x, a.y - 56, a.x + 24, a.y - 46 - flap);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(a.x, a.y - 50, 13, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f2a541';
    g.beginPath(); g.moveTo(a.x + a.dir * 12, a.y - 51); g.lineTo(a.x + a.dir * 22, a.y - 49); g.lineTo(a.x + a.dir * 12, a.y - 47); g.closePath(); g.fill();
  }
}
