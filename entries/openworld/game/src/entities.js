// People, creatures and the horse: who lives in the vale and how they move.
import { VILLAGES, HORSE_HOME } from './world-data.js';
import { createRandom, dist } from './random.js';
import { canStand, isWater } from './world-gen.js';

export const NPC_DEFS = [
  { id: 'elder', name: 'Elder Maren', village: 'bramblewick', cloak: '#7a4a8c', hat: 'hood',
    lines: ['The lanterns went dark one by one, Warden. Someone must walk the route again.',
      'Gather five lantern shards from the meadows, then take them to the lighthouse.'] },
  { id: 'baker', name: 'Bram the Baker', village: 'bramblewick', cloak: '#b5542f', hat: 'cap',
    lines: ['Fresh ember-buns! Take an apple for the road — press 1 to eat when you are hurt.',
      'Bramble the horse is in the paddock south of the plaza. Press E beside her to ride.'] },
  { id: 'keeper', name: 'Keeper Odile', village: 'bramblewick', cloak: '#38618c', hat: 'hood', dx: -420, dy: 610,
    lines: ['I keep the Ember Lighthouse. Bring me five shards and I will wake its lamp.',
      'Marsh wisps have been stealing light from the shore. Mind them after dark.'] },
  { id: 'miller', name: 'Miller Fen', village: 'bramblewick', cloak: '#5d6e46', hat: 'cap', dx: 850, dy: -770,
    lines: ['My windmill lost its brass gear somewhere on the hill. Find it, would you?',
      'The sails have not turned in a week. The whole vale feels it.'] },
  { id: 'fisher', name: 'Sella the Fisher', village: 'saltmere', cloak: '#2e7f86', hat: 'cap',
    lines: ['The boat at the dock is yours to sail, Warden. E to board, E again at a shore.',
      'Mirror Lake is quicker by water than by road, if the wind is kind.'] },
  { id: 'smith', name: 'Smith Corin', village: 'pinehollow', cloak: '#6e5540', hat: 'cap',
    lines: ['Wolves den in the pines north of here. Your sword arm looks ready, though.',
      'Click or press F to swing. A dash with Space gets you out of a bite.'] },
  { id: 'merchant', name: 'Merchant Zahra', village: 'solace', cloak: '#c98a3d', hat: 'hood',
    lines: ['Dune glass, sun melons, maps of everywhere! The desert rewards the curious.',
      'Chests hide at old places. The ruins of Aurel still keep one.'] },
  { id: 'warden', name: 'Warden Ilya', village: 'frostwatch', cloak: '#6b7f96', hat: 'hood',
    lines: ['From Frostwatch you can see every beacon in the vale. Light them all.',
      'The Crystal Spire answers when the four beacons burn together.'] },
  { id: 'child', name: 'Pip', village: 'bramblewick', cloak: '#e08a3d', hat: 'cap',
    lines: ['I counted twenty-four shards hiding in the vale. Bet you cannot find them all!',
      'Press M for the big map. The gold line is your route.'] },
  { id: 'herbalist', name: 'Herbalist Wren', village: 'pinehollow', cloak: '#4d7a4a', hat: 'hood',
    lines: ['Moonherbs mend what wolves tear. Gather them where the flowers grow thick.',
      'At night the fireflies gather round the Elder Tree. It is worth the walk.'] },
];

export function createNpcs() {
  const random = createRandom(777);
  return NPC_DEFS.map((def) => {
    const village = VILLAGES.find((v) => v.id === def.village);
    const x = village.x + (def.dx ?? (random() - 0.5) * 260);
    const y = village.y + (def.dy ?? (random() - 0.5) * 200);
    return { ...def, x, y, homeX: x, homeY: y, tx: x, ty: y, wait: random() * 3, dir: 1, walkPhase: random() * 6 };
  });
}

const ENEMY_ZONES = [
  { kind: 'slime', x: 1500, y: 2100, n: 4 }, { kind: 'slime', x: 2600, y: 2300, n: 4 },
  { kind: 'wolf', x: 1100, y: 700, n: 4 }, { kind: 'wolf', x: 2100, y: 900, n: 3 },
  { kind: 'wisp', x: 900, y: 3150, n: 4 }, { kind: 'wisp', x: 3000, y: 1500, n: 3 },
  { kind: 'scorpion', x: 4300, y: 2700, n: 4 }, { kind: 'wolf', x: 4000, y: 950, n: 3 },
  { kind: 'slime', x: 3500, y: 2600, n: 3 }, { kind: 'wisp', x: 1800, y: 3000, n: 3 },
];
const ENEMY_STATS = {
  slime: { hp: 30, speed: 78, damage: 8, coins: 6 },
  wolf: { hp: 46, speed: 168, damage: 12, coins: 10 },
  wisp: { hp: 38, speed: 128, damage: 14, coins: 14 },
  scorpion: { hp: 52, speed: 118, damage: 16, coins: 16 },
};

export function createEnemies() {
  const random = createRandom(4242);
  const enemies = [];
  let id = 0;
  for (const zone of ENEMY_ZONES) {
    for (let i = 0; i < zone.n; i++) {
      const x = zone.x + (random() - 0.5) * 420;
      const y = zone.y + (random() - 0.5) * 320;
      if (isWater(x, y)) continue;
      const stats = ENEMY_STATS[zone.kind];
      enemies.push({
        id: id++, kind: zone.kind, x, y, homeX: x, homeY: y,
        hp: stats.hp, maxHp: stats.hp, speed: stats.speed, damage: stats.damage,
        coins: stats.coins, vx: 0, vy: 0, attackCd: 0, hurt: 0, phase: random() * 6.28, alive: true,
      });
    }
  }
  return enemies;
}

export function createAnimals() {
  const random = createRandom(99);
  const animals = [];
  const flocks = [[1250, 2750, 'sheep', 6], [800, 2350, 'sheep', 5], [2300, 3350, 'gull', 7], [3900, 1750, 'gull', 6], [1700, 1450, 'rabbit', 5]];
  for (const [cx, cy, kind, n] of flocks) {
    for (let i = 0; i < n; i++) {
      animals.push({
        kind, x: cx + (random() - 0.5) * 300, y: cy + (random() - 0.5) * 200,
        tx: cx, ty: cy, wait: random() * 4, phase: random() * 6.28, dir: 1,
      });
    }
  }
  return animals;
}

export function createHorse() {
  return { name: HORSE_HOME.name, x: HORSE_HOME.x, y: HORSE_HOME.y, dir: 1, angle: 0, gallop: 0 };
}

function wander(world, e, dt, radius, speed, random) {
  e.wait -= dt;
  if (e.wait <= 0) {
    e.tx = e.homeX + (random() - 0.5) * radius * 2;
    e.ty = e.homeY + (random() - 0.5) * radius * 1.4;
    e.wait = 2 + random() * 4;
  }
  const d = dist(e.x, e.y, e.tx, e.ty);
  if (d > 8) {
    const vx = ((e.tx - e.x) / d) * speed, vy = ((e.ty - e.y) / d) * speed;
    if (canStand(world, e.x + vx * dt, e.y, 12, 'foot')) e.x += vx * dt;
    if (canStand(world, e.x, e.y + vy * dt, 12, 'foot')) e.y += vy * dt;
    e.dir = vx < 0 ? -1 : 1;
    e.walkPhase = (e.walkPhase || 0) + dt * 9;
    return true;
  }
  return false;
}

export function updateNpcs(world, npcs, dt, random) {
  for (const npc of npcs) wander(world, npc, dt, 90, 52, random);
}

export function updateAnimals(world, animals, dt, random) {
  for (const a of animals) {
    a.phase += dt * (a.kind === 'gull' ? 7 : 3);
    const home = { homeX: a.x, homeY: a.y };
    if (a.kind === 'gull') {
      a.x += Math.cos(a.phase * 0.4) * 46 * dt;
      a.y += Math.sin(a.phase * 0.53) * 30 * dt;
      a.dir = Math.cos(a.phase * 0.4) < 0 ? -1 : 1;
    } else {
      wander(world, Object.assign(a, home), dt, 130, a.kind === 'rabbit' ? 95 : 34, random);
    }
  }
}

/** Enemies chase inside their territory; returns damage dealt to player. */
export function updateEnemies(world, enemies, player, dt, onHitPlayer) {
  for (const e of enemies) {
    if (!e.alive) continue;
    e.phase += dt * 5;
    e.attackCd = Math.max(0, e.attackCd - dt);
    e.hurt = Math.max(0, e.hurt - dt);
    const dPlayer = dist(e.x, e.y, player.x, player.y);
    const aggro = player.mode !== 'boat' && dPlayer < 330 && dist(e.x, e.y, e.homeX, e.homeY) < 620;
    let vx = e.vx, vy = e.vy;
    e.vx *= 0.86; e.vy *= 0.86;
    if (aggro && dPlayer > 44) {
      vx += ((player.x - e.x) / dPlayer) * e.speed;
      vy += ((player.y - e.y) / dPlayer) * e.speed;
    } else if (!aggro) {
      const dHome = dist(e.x, e.y, e.homeX, e.homeY);
      if (dHome > 60) {
        vx += ((e.homeX - e.x) / dHome) * e.speed * 0.35;
        vy += ((e.homeY - e.y) / dHome) * e.speed * 0.35;
      } else {
        vx += Math.cos(e.phase * 0.7) * 22;
        vy += Math.sin(e.phase * 0.9) * 22;
      }
    }
    const nx = e.x + vx * dt, ny = e.y + vy * dt;
    if (e.kind === 'wisp' || canStand(world, nx, e.y, 14, 'foot')) e.x = nx;
    if (e.kind === 'wisp' || canStand(world, e.x, ny, 14, 'foot')) e.y = ny;
    e.dir = vx < -4 ? -1 : vx > 4 ? 1 : e.dir || 1;
    if (aggro && dPlayer < 52 && e.attackCd === 0) {
      e.attackCd = 0.9;
      onHitPlayer(e);
    }
  }
}
