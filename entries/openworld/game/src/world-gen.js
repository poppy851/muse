// Procedural dressing of the vale: terrain painting, forests, houses,
// rocks, flowers, collectibles and collision. Deterministic from a seed.
import { WORLD } from './config.js';
import { LAKE, RIVER, ROADS, SEA_Y, VILLAGES, LANDMARKS, biomeAt } from './world-data.js';
import { createRandom, noise2, clamp, dist, distToSegment } from './random.js';

export const TERRAIN_SCALE = 0.4;

export function isWater(x, y) {
  if (y > SEA_Y + 26) return true;
  const lakeD = ((x - LAKE.x) / (LAKE.rx - 8)) ** 2 + ((y - LAKE.y) / (LAKE.ry - 8)) ** 2;
  if (lakeD < 1) return true;
  for (let i = 0; i < RIVER.length - 1; i++) {
    if (distToSegment(x, y, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]) < 52) return true;
  }
  return false;
}

export function onRoad(x, y, width = 46) {
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      if (distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]) < width) return true;
    }
  }
  return false;
}

const BIOME_COLORS = {
  meadow: ['#79b657', '#86c160', '#6fae52', '#93c96b'],
  pine: ['#4d7a4a', '#557f4e', '#456f45', '#5d8a55'],
  desert: ['#e8c98a', '#efD49a', '#e2bf7c', '#f2daa6'],
  snow: ['#e9eef2', '#dfe8ee', '#f2f5f7', '#d3e0e8'],
  beach: ['#eed9a4', '#f4e3b2', '#e7d096', '#f7eabd'],
  lake: ['#3d8fb8'], sea: ['#2f7fa8'],
};

function paintTerrain(random) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(WORLD.width * TERRAIN_SCALE);
  c.height = Math.ceil(WORLD.height * TERRAIN_SCALE);
  const g = c.getContext('2d');
  const s = TERRAIN_SCALE;
  // Biome ground in soft noisy cells.
  const cell = 90;
  for (let y = 0; y < WORLD.height; y += cell) {
    for (let x = 0; x < WORLD.width; x += cell) {
      const biome = biomeAt(x + cell / 2, y + cell / 2);
      const colors = BIOME_COLORS[biome];
      const n = noise2(x, y, 420);
      g.fillStyle = colors[Math.min(colors.length - 1, Math.floor(n * colors.length))];
      g.fillRect(x * s - 1, y * s - 1, cell * s + 2, cell * s + 2);
    }
  }
  // Grass / sand speckle.
  for (let i = 0; i < 9000; i++) {
    const x = random() * WORLD.width, y = random() * WORLD.height;
    const biome = biomeAt(x, y);
    if (biome === 'lake' || biome === 'sea') continue;
    g.fillStyle = biome === 'desert' || biome === 'beach' ? 'rgba(180,140,70,0.25)'
      : biome === 'snow' ? 'rgba(255,255,255,0.5)' : 'rgba(40,90,40,0.20)';
    g.fillRect(x * s, y * s, 3 + random() * 7, 2 + random() * 3);
  }
  // Crop fields near the farming villages.
  const fields = [[760, 2280], [1320, 2320], [700, 1280], [2380, 1280], [4180, 2680]];
  for (const [fx, fy] of fields) {
    for (let row = 0; row < 7; row++) {
      g.fillStyle = row % 2 ? '#c9a94e' : '#b9973f';
      g.fillRect(fx * s, (fy + row * 26) * s, 300 * s, 20 * s);
    }
    g.strokeStyle = 'rgba(90,60,30,0.55)'; g.lineWidth = 3;
    g.strokeRect(fx * s, fy * s, 300 * s, 182 * s);
  }
  // Mirror Lake and the southern sea, with pale shorelines.
  const water = (draw) => { draw(); };
  g.fillStyle = '#e9d9a8';
  g.beginPath(); g.ellipse(LAKE.x * s, LAKE.y * s, (LAKE.rx + 34) * s, (LAKE.ry + 34) * s, 0, 0, Math.PI * 2); g.fill();
  const lakeGrad = g.createRadialGradient(LAKE.x * s, LAKE.y * s, 40, LAKE.x * s, LAKE.y * s, LAKE.rx * s);
  lakeGrad.addColorStop(0, '#57b6d9'); lakeGrad.addColorStop(0.7, '#3d8fb8'); lakeGrad.addColorStop(1, '#2f76a0');
  g.fillStyle = lakeGrad;
  g.beginPath(); g.ellipse(LAKE.x * s, LAKE.y * s, LAKE.rx * s, LAKE.ry * s, 0, 0, Math.PI * 2); g.fill();
  const seaGrad = g.createLinearGradient(0, SEA_Y * s, 0, WORLD.height * s);
  seaGrad.addColorStop(0, '#4aa3c7'); seaGrad.addColorStop(1, '#22648c');
  g.fillStyle = seaGrad;
  g.fillRect(0, (SEA_Y + 18) * s, WORLD.width * s, (WORLD.height - SEA_Y) * s);
  g.fillStyle = 'rgba(255,255,255,0.65)';
  for (let x = 0; x < WORLD.width; x += 90) {
    g.beginPath();
    g.ellipse((x + 40 * Math.sin(x * 0.01)) * s, (SEA_Y + 30) * s, 52 * s, 7 * s, 0, 0, Math.PI * 2);
    g.fill();
  }
  // The river, bank first then water.
  const strokeRiver = (width, style) => {
    g.strokeStyle = style; g.lineWidth = width * s; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    RIVER.forEach(([x, y], i) => (i === 0 ? g.moveTo(x * s, y * s) : g.lineTo(x * s, y * s)));
    g.stroke();
  };
  strokeRiver(150, '#e9d9a8');
  strokeRiver(112, '#3d8fb8');
  strokeRiver(70, '#57b6d9');
  water(() => {});
  // Roads: dark edge, sandy bed, pale centre, stepping stones.
  const strokeRoad = (width, style) => {
    g.strokeStyle = style; g.lineWidth = width * s; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const road of ROADS) {
      g.beginPath();
      road.forEach(([x, y], i) => (i === 0 ? g.moveTo(x * s, y * s) : g.lineTo(x * s, y * s)));
      g.stroke();
    }
  };
  strokeRoad(62, 'rgba(120,90,55,0.85)');
  strokeRoad(52, '#d9bc85');
  strokeRoad(38, '#e6cc97');
  g.fillStyle = 'rgba(150,125,90,0.5)';
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = dist(ax, ay, bx, by);
      for (let d = 30; d < len; d += 64) {
        const t = d / len;
        const x = ax + (bx - ax) * t + (random() - 0.5) * 26;
        const y = ay + (by - ay) * t + (random() - 0.5) * 26;
        g.beginPath(); g.ellipse(x * s, y * s, 9 * s, 6 * s, random() * 3, 0, Math.PI * 2); g.fill();
      }
    }
  }
  // Village plazas.
  for (const v of VILLAGES) {
    g.fillStyle = '#e2c893';
    g.beginPath(); g.ellipse(v.x * s, v.y * s, 210 * s, 165 * s, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(120,90,55,0.6)'; g.lineWidth = 4 * s;
    g.beginPath(); g.ellipse(v.x * s, v.y * s, 150 * s, 112 * s, 0, 0, Math.PI * 2); g.stroke();
  }
  // Dune ridges in the desert.
  g.strokeStyle = 'rgba(190,145,75,0.55)'; g.lineWidth = 5 * s;
  for (let i = 0; i < 46; i++) {
    const x = 3600 + random() * 1500, y = 2620 + random() * 720;
    g.beginPath(); g.arc(x * s, y * s, (60 + random() * 130) * s, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
  }
  return c;
}

function scatter(random, count, accept) {
  const out = [];
  let guard = count * 30;
  while (out.length < count && guard-- > 0) {
    const x = 60 + random() * (WORLD.width - 120);
    const y = 60 + random() * (WORLD.height - 120);
    if (accept(x, y)) out.push({ x, y, seed: random() });
  }
  return out;
}

export function createWorld(seed = 20261224) {
  const random = createRandom(seed);
  const terrain = paintTerrain(random);

  const houses = [];
  for (const v of VILLAGES) {
    for (let i = 0; i < v.houses; i++) {
      const angle = (i / v.houses) * Math.PI * 2 + random() * 0.5;
      const ring = 150 + random() * 130;
      const x = v.x + Math.cos(angle) * ring * 1.25;
      const y = v.y + Math.sin(angle) * ring * 0.92;
      if (isWater(x, y)) continue;
      houses.push({
        x, y, w: 92 + random() * 46, h: 74 + random() * 30,
        roof: v.roof, wall: v.wall, village: v.id, seed: random(),
      });
    }
  }

  const clearOfHomes = (x, y, pad) =>
    houses.every((h) => dist(x, y, h.x, h.y) > pad) &&
    VILLAGES.every((v) => dist(x, y, v.x, v.y) > 240) &&
    LANDMARKS.every((l) => dist(x, y, l.x, l.y) > 150);

  const trees = scatter(random, 620, (x, y) => {
    const b = biomeAt(x, y);
    if (b === 'lake' || b === 'sea' || b === 'desert' || b === 'beach') return false;
    const density = b === 'pine' ? 0.95 : b === 'snow' ? 0.35 : 0.55;
    return noise2(x, y, 650) < density && !onRoad(x, y, 58) && !isWater(x, y) && clearOfHomes(x, y, 95);
  }).map((t) => ({ ...t, kind: biomeAt(t.x, t.y) === 'pine' || biomeAt(t.x, t.y) === 'snow' ? 'pine' : 'oak', size: 0.8 + t.seed * 0.55 }));

  const palms = scatter(random, 60, (x, y) => {
    const b = biomeAt(x, y);
    return (b === 'beach' || b === 'desert') && !onRoad(x, y, 56) && !isWater(x, y) && clearOfHomes(x, y, 90);
  }).map((t) => ({ ...t, kind: 'palm', size: 0.85 + t.seed * 0.4 }));
  trees.push(...palms);

  const rocks = scatter(random, 190, (x, y) => {
    const b = biomeAt(x, y);
    return b !== 'lake' && b !== 'sea' && !onRoad(x, y, 52) && !isWater(x, y) && clearOfHomes(x, y, 80);
  }).map((r) => ({ ...r, size: 0.6 + r.seed * 1.1, snow: biomeAt(r.x, r.y) === 'snow' }));

  const flowers = scatter(random, 700, (x, y) => {
    const b = biomeAt(x, y);
    return (b === 'meadow' || b === 'pine') && !isWater(x, y);
  }).map((f) => ({ ...f, hue: Math.floor(f.seed * 5) }));

  const colliders = [];
  for (const t of trees) colliders.push({ x: t.x, y: t.y + 6, r: 15 * t.size });
  for (const r of rocks) if (r.size > 0.85) colliders.push({ x: r.x, y: r.y, r: 24 * r.size });
  for (const h of houses) colliders.push({ x: h.x, y: h.y, r: Math.max(h.w, h.h) * 0.46 });
  for (const l of LANDMARKS) if (l.kind !== 'lake') colliders.push({ x: l.x, y: l.y, r: l.kind === 'castle' ? 120 : 58 });

  // Collectibles: lantern shards at scenic spots, herbs, and chests.
  const shardSpots = [
    [1250, 2380], [1680, 1980], [2150, 1520], [980, 1500], [760, 3050],
    [2400, 2980], [2950, 2100], [3350, 1250], [4050, 980], [4600, 2650],
    [1500, 760], [2750, 2620], [1780, 2980], [3680, 820], [4300, 900],
    [660, 3120], [1900, 1620], [3180, 1480], [2650, 820], [4450, 2800],
    [1150, 2050], [3050, 3050], [850, 900], [4750, 3150],
  ];
  const pickups = shardSpots.map(([x, y], i) => ({ id: 'shard-' + i, kind: 'shard', x, y, taken: false }));
  for (let i = 0; i < 16; i++) {
    const spots = scatter(random, 1, (x, y) => !isWater(x, y) && biomeAt(x, y) !== 'desert');
    if (spots[0]) pickups.push({ id: 'herb-' + i, kind: 'herb', x: spots[0].x, y: spots[0].y, taken: false });
  }
  const chests = [
    { id: 'chest-ruins', x: 2830, y: 2420, coins: 60, opened: false },
    { id: 'chest-elder', x: 1580, y: 690, coins: 45, opened: false },
    { id: 'chest-spire', x: 3260, y: 1700, coins: 80, opened: false },
    { id: 'chest-dune', x: 4820, y: 2780, coins: 70, opened: false },
    { id: 'chest-frost', x: 4180, y: 620, coins: 65, opened: false },
    { id: 'chest-stones', x: 1860, y: 3180, coins: 40, opened: false },
  ];

  return { terrain, trees, rocks, flowers, houses, colliders, pickups, chests };
}

/** Can a circle at (x,y) stand there, given travel mode foot|horse|boat? */
export function canStand(world, x, y, radius, mode) {
  if (x < 40 || y < 40 || x > WORLD.width - 40 || y > WORLD.height - 40) return false;
  const water = isWater(x, y);
  if (mode === 'boat') return water || y > SEA_Y - 60;
  if (water) return false;
  for (const c of world.colliders) {
    const dx = x - c.x, dy = y - c.y;
    if (Math.abs(dx) > 160 || Math.abs(dy) > 160) continue;
    const rr = c.r + radius - 6;
    if (dx * dx + dy * dy < rr * rr) return false;
  }
  return true;
}

export { clamp };
