// Ember Vale boot and game loop: movement on foot, by horse and by sail,
// sword combat, talking, quests, discovery, weather and saving.
// ?shot=cover|village|map|night stages a screenshot scene (see shots.js).
import { STEP, DAY_SECONDS, SAVE_KEY, PLAYER, VIEW } from './config.js';
import { createWorld, canStand, isWater } from './world-gen.js';
import { LANDMARKS, VILLAGES, BEACONS, DOCKS } from './world-data.js';
import { createNpcs, createEnemies, createAnimals, createHorse, updateNpcs, updateAnimals, updateEnemies } from './entities.js';
import { createInput, ACT_INTERACT, ACT_ATTACK, ACT_MAP, ACT_PAUSE, ACT_HELP, ACT_HEAL, ACT_DASH, ACT_MUTE, ACT_CONFIRM } from './input.js';
import { createRenderer } from './render.js';
import { drawHud, drawTitle, drawWorldMap, drawOverlayScreen } from './hud.js';
import { currentQuest, checkQuestAdvance, GEAR_SPOT } from './quests.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { clamp, dist, createRandom } from './random.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const ambientRandom = createRandom(20261226);

function freshState() {
  return {
    world: createWorld(),
    npcs: createNpcs(),
    enemies: createEnemies(),
    animals: createAnimals(),
    horse: createHorse(),
    player: {
      x: 1050, y: 2660, vx: 0, vy: 0, dir: 1, aimAngle: -Math.PI / 2,
      hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      stamina: PLAYER.maxStamina, maxStamina: PLAYER.maxStamina,
      coins: 20, herbs: 1, mode: 'foot', moving: false, walkPhase: 0,
      swingT: 0, swingCd: 0, dashT: 0, dashCd: 0, invulnerable: 0, angle: 0,
    },
    cam: { x: 1050, y: 2550, zoom: 0.92 },
    screen: 'title', showMap: false, showHelp: false,
    time: 0, dayT: 0.37, darkness: 0, dusk: 0,
    weather: 'fair', weatherT: 70,
    questIndex: 0, shards: 0, wispsDefeated: 0, hasGear: false,
    beaconsLit: [], discovered: [], visitedVillages: ['bramblewick'],
    dialogue: null, prompt: '', toast: '', toastT: 0,
    particles: [], floaters: [], windmillAngle: 0.6,
    best: '', saveT: 0, victoryShown: false,
  };
}

const state = freshState();
const renderer = createRenderer(canvas);

function announce(message) { status.textContent = message; }
function toast(message, seconds = 4) {
  state.toast = message; state.toastT = seconds;
  announce(message);
}
function floater(x, y, text, color = '#ffd873') {
  state.floaters.push({ x, y, text, color, life: 1.5 });
}
function burst(x, y, color, n = 14, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = ambientRandom() * Math.PI * 2;
    const v = speed * (0.35 + ambientRandom() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      life: 0.55 + ambientRandom() * 0.6, maxLife: 1.1,
      size: 2.6 + ambientRandom() * 3.4, color,
    });
  }
}

function saveGame() {
  if (shot) return;
  try {
    const p = state.player;
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({
      x: p.x, y: p.y, hp: p.hp, coins: p.coins, herbs: p.herbs,
      questIndex: state.questIndex, shards: state.shards,
      taken: state.world.pickups.filter((k) => k.taken).map((k) => k.id),
      chests: state.world.chests.filter((c) => c.opened).map((c) => c.id),
      beaconsLit: state.beaconsLit, discovered: state.discovered,
      wispsDefeated: state.wispsDefeated, hasGear: state.hasGear, dayT: state.dayT,
    }));
  } catch { /* storage may be unavailable; the visit still plays */ }
}

function loadGame() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const save = JSON.parse(raw);
    const p = state.player;
    p.x = save.x ?? p.x; p.y = save.y ?? p.y;
    p.hp = clamp(save.hp ?? p.hp, 20, p.maxHp);
    p.coins = save.coins ?? p.coins; p.herbs = save.herbs ?? p.herbs;
    state.questIndex = save.questIndex ?? 0;
    state.shards = save.shards ?? 0;
    state.beaconsLit = save.beaconsLit ?? [];
    state.discovered = save.discovered ?? [];
    state.wispsDefeated = save.wispsDefeated ?? 0;
    state.hasGear = Boolean(save.hasGear);
    state.dayT = save.dayT ?? state.dayT;
    for (const pickup of state.world.pickups) if ((save.taken ?? []).includes(pickup.id)) pickup.taken = true;
    for (const chest of state.world.chests) if ((save.chests ?? []).includes(chest.id)) chest.opened = true;
    state.cam.x = p.x; state.cam.y = p.y;
    if (state.questIndex > 0 || state.shards > 0) {
      state.best = `Saved route found: ${currentQuest(state).title} · ${state.shards} shards · ${state.beaconsLit.length}/4 beacons`;
    }
  } catch { /* a corrupt save simply starts a fresh route */ }
}

function updateLight() {
  const t = state.dayT;
  // Sunrise 0.27, noon 0.5, sunset 0.73.
  const sun = Math.sin(((t - 0.27) / 0.46) * Math.PI);
  state.darkness = clamp(0.78 - clamp(sun, -0.4, 1) * 0.95, 0, 0.8);
  state.dusk = clamp(1 - Math.abs(t - 0.735) / 0.045, 0, 1) + clamp(1 - Math.abs(t - 0.265) / 0.04, 0, 1) * 0.7;
}

function hurtPlayer(enemy) {
  const p = state.player;
  if (p.invulnerable > 0 || state.screen !== 'play') return;
  p.hp -= enemy.damage;
  p.invulnerable = 0.85;
  const d = Math.max(1, dist(enemy.x, enemy.y, p.x, p.y));
  p.vx += ((p.x - enemy.x) / d) * 320;
  p.vy += ((p.y - enemy.y) / d) * 320;
  burst(p.x, p.y - 36, '#e5534b', 10, 110);
  floater(p.x, p.y - 92, `-${enemy.damage}`, '#ff9d94');
  audio.hurt();
  if (p.hp <= 0) {
    state.screen = 'dead';
    announce('You fell. The Wardens carry you back to Bramblewick.');
  }
}

function swingSword() {
  const p = state.player;
  if (p.swingCd > 0 || p.mode === 'boat') return;
  p.swingCd = 0.34; p.swingT = 0.22;
  audio.swing();
  let hitAny = false;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d > 104) continue;
    let rel = Math.atan2(e.y - p.y, e.x - p.x) - p.aimAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.25) continue;
    hitAny = true;
    e.hp -= 20; e.hurt = 0.22;
    e.vx += Math.cos(p.aimAngle) * 300;
    e.vy += Math.sin(p.aimAngle) * 300;
    burst(e.x, e.y - 30, e.kind === 'wisp' ? '#8ce6ff' : '#ffd873', 12, 140);
    if (e.hp <= 0) {
      e.alive = false;
      p.coins += e.coins;
      floater(e.x, e.y - 80, `+${e.coins} coins`);
      burst(e.x, e.y - 30, '#f2c94c', 22, 180);
      audio.coin();
      if (e.kind === 'wisp') {
        state.wispsDefeated += 1;
        const advance = checkQuestAdvance(state);
        if (advance) { toast(advance, 6); audio.quest(); }
      }
      saveGame();
    }
  }
  if (hitAny) audio.hit();
}

function nearestInteractable() {
  const p = state.player;
  if (state.dialogue) return { kind: 'dialogue', prompt: 'E · Continue' };
  for (const npc of state.npcs) {
    if (dist(p.x, p.y, npc.x, npc.y) < 92 && p.mode === 'foot') {
      return { kind: 'npc', npc, prompt: `E · Talk to ${npc.name}` };
    }
  }
  for (const beacon of BEACONS) {
    if (dist(p.x, p.y, beacon.x, beacon.y) < 105 && !state.beaconsLit.includes(beacon.id)) {
      return { kind: 'beacon', beacon, prompt: `E · Light the ${beacon.name}` };
    }
  }
  if (state.questIndex === 4 && !state.hasGear && dist(p.x, p.y, GEAR_SPOT.x, GEAR_SPOT.y) < 90) {
    return { kind: 'gear', prompt: 'E · Pick up the brass gear' };
  }
  for (const chest of state.world.chests) {
    if (!chest.opened && dist(p.x, p.y, chest.x, chest.y) < 88) {
      return { kind: 'chest', chest, prompt: 'E · Open the old chest' };
    }
  }
  const spire = LANDMARKS.find((l) => l.id === 'spire');
  if (state.questIndex === 6 && dist(p.x, p.y, spire.x, spire.y) < 190) {
    return { kind: 'spire', prompt: 'E · Wake the Crystal Spire' };
  }
  if (p.mode === 'horse') return { kind: 'dismount', prompt: 'E · Dismount' };
  if (p.mode === 'boat') {
    const nearShore = DOCKS.some((d) => dist(p.x, p.y, d.x, d.y) < 260)
      || !isWater(p.x + Math.cos(p.aimAngle) * 70, p.y + Math.sin(p.aimAngle) * 70);
    if (nearShore) return { kind: 'land', prompt: 'E · Step ashore' };
    return null;
  }
  if (dist(p.x, p.y, state.horse.x, state.horse.y) < 105) {
    return { kind: 'mount', prompt: `E · Ride ${state.horse.name} the horse` };
  }
  for (const dock of DOCKS) {
    if (dist(p.x, p.y, dock.x, dock.y) < 190) {
      return { kind: 'sail', dock, prompt: `E · Sail from ${dock.name}` };
    }
  }
  return null;
}

function talkTo(npc) {
  const quest = currentQuest(state);
  let line = npc.lines[ambientRandom() < 0.5 ? 0 : npc.lines.length - 1];
  if (npc.id === 'elder' && quest.id === 'elder') {
    line = npc.lines[0] + ' ' + npc.lines[1];
    state.questIndex += 1;
    audio.quest(); saveGame();
  } else if (npc.id === 'keeper' && quest.id === 'keeper') {
    if (state.shards >= 5) {
      line = 'Five shards, still warm with light! The lamp wakes — but wisps are stealing its glow from the marsh shore. Drive off three of them.';
      state.questIndex += 1;
      burst(660, 3260 - 275, '#ffd873', 40, 220);
      audio.beacon(); saveGame();
    } else {
      line = `You carry ${state.shards} shards. The lamp needs five, Warden — search the meadows along the gold route.`;
    }
  } else if (npc.id === 'miller' && quest.id === 'gear' && state.hasGear) {
    line = 'My brass gear! Hear that? The sails turn again. Now light the four beacons, and the Spire will answer.';
    state.questIndex += 1;
    state.hasGear = false;
    audio.quest(); saveGame();
  } else if (npc.id === 'miller' && quest.id === 'gear') {
    line = npc.lines[0];
  }
  state.dialogue = { name: npc.name, line, npcId: npc.id, index: 0 };
  npc.dir = state.player.x < npc.x ? -1 : 1;
  announce(`${npc.name}: ${line}`);
}

function interact() {
  const found = nearestInteractable();
  if (!found) return;
  const p = state.player;
  switch (found.kind) {
    case 'dialogue': state.dialogue = null; break;
    case 'npc': talkTo(found.npc); break;
    case 'beacon': {
      state.beaconsLit.push(found.beacon.id);
      burst(found.beacon.x, found.beacon.y - 110, '#ff8a3d', 42, 210);
      floater(found.beacon.x, found.beacon.y - 190, `${found.beacon.name} lit!`);
      toast(`${found.beacon.name} lit — ${state.beaconsLit.length} of 4 beacons burn.`, 5);
      audio.beacon();
      const advance = checkQuestAdvance(state);
      if (advance) setTimeout(() => { toast(advance, 7); audio.quest(); }, 900);
      saveGame();
      break;
    }
    case 'gear':
      state.hasGear = true;
      toast('Brass gear found! Return it to Miller Fen at Windmill Hill.', 6);
      audio.pickup(); saveGame();
      break;
    case 'chest': {
      found.chest.opened = true;
      p.coins += found.chest.coins;
      burst(found.chest.x, found.chest.y - 40, '#f2c94c', 30, 190);
      floater(found.chest.x, found.chest.y - 96, `+${found.chest.coins} coins`);
      audio.coin(); saveGame();
      break;
    }
    case 'spire':
      state.questIndex += 1;
      state.screen = 'victory';
      burst(p.x, p.y - 160, '#8ce6ff', 90, 300);
      burst(p.x, p.y - 160, '#ffd873', 60, 240);
      audio.beacon(); audio.quest(); saveGame();
      break;
    case 'mount':
      p.mode = 'horse';
      toast(`Riding ${state.horse.name}. Shift to gallop, E to dismount.`, 3.5);
      break;
    case 'dismount': {
      p.mode = 'foot';
      state.horse.x = p.x - p.dir * 56; state.horse.y = p.y + 18; state.horse.dir = p.dir;
      break;
    }
    case 'sail':
      p.mode = 'boat';
      p.x = found.dock.x + 96; p.y = found.dock.y + 70;
      p.angle = Math.PI / 2;
      toast('Under sail. Steer with WASD, press E near a shore to land.', 4.5);
      audio.splash();
      break;
    case 'land': {
      // Step to the nearest dry ground around the boat.
      let landed = false;
      for (let r = 60; r <= 220 && !landed; r += 32) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
          if (canStand(state.world, x, y, PLAYER.radius, 'foot')) {
            p.x = x; p.y = y; landed = true; break;
          }
        }
      }
      if (landed) { p.mode = 'foot'; audio.splash(); }
      else toast('Too far from shore — sail closer to land.', 3);
      break;
    }
    default: break;
  }
}

function discover() {
  const p = state.player;
  for (const landmark of LANDMARKS) {
    if (state.discovered.includes(landmark.id)) continue;
    if (dist(p.x, p.y, landmark.x, landmark.y) < 300) {
      state.discovered.push(landmark.id);
      p.coins += 15;
      toast(`✦ ${landmark.name} discovered — ${landmark.blurb} (+15 coins)`, 6);
      burst(p.x, p.y - 70, '#ffd873', 24, 170);
      audio.quest(); saveGame();
    }
  }
  for (const village of VILLAGES) {
    if (state.visitedVillages.includes(village.id)) continue;
    if (dist(p.x, p.y, village.x, village.y) < 330) {
      state.visitedVillages.push(village.id);
      toast(`Welcome to ${village.name}. Talk to its people with E.`, 5);
      audio.pickup();
    }
  }
}

function collect() {
  const p = state.player;
  for (const pickup of state.world.pickups) {
    if (pickup.taken || dist(p.x, p.y, pickup.x, pickup.y) > 46) continue;
    pickup.taken = true;
    if (pickup.kind === 'shard') {
      state.shards += 1;
      floater(pickup.x, pickup.y - 70, `◆ Shard ${state.shards}/24`);
      burst(pickup.x, pickup.y - 30, '#ffd873', 20, 160);
      audio.pickup();
      const advance = checkQuestAdvance(state);
      if (advance) { toast(advance, 6); audio.quest(); }
      else if (currentQuest(state).id === 'shards') toast(`Lantern shard ${Math.min(state.shards, 5)} of 5 gathered.`, 3);
    } else {
      p.herbs += 1;
      floater(pickup.x, pickup.y - 60, '❀ Moonherb (press 1 to heal)', '#b39ddb');
      audio.pickup();
    }
    saveGame();
  }
}

function stepWorld(dt, input) {
  const p = state.player;
  state.time += dt;
  state.dayT = (state.dayT + dt / DAY_SECONDS) % 1;
  updateLight();
  state.windmillAngle += dt * (state.questIndex >= 5 ? 0.85 : 0.12);
  state.toastT = Math.max(0, state.toastT - dt);

  // Weather turns slowly; rain is a passing mood, never a wall.
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    state.weather = state.weather === 'rain' ? 'fair' : (ambientRandom() < 0.34 ? 'rain' : 'fair');
    state.weatherT = 55 + ambientRandom() * 70;
    if (state.weather === 'rain' && state.screen === 'play') toast('Rain sweeps over the vale…', 3);
  }

  updateNpcs(state.world, state.npcs, dt, ambientRandom);
  updateAnimals(state.world, state.animals, dt, ambientRandom);
  if (state.screen === 'play' && !state.dialogue) {
    updateEnemies(state.world, state.enemies, p, dt, hurtPlayer);
  }

  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 190 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  for (const floaterItem of state.floaters) {
    floaterItem.y -= 42 * dt;
    floaterItem.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  if (state.screen === 'title') {
    // A slow establishing pan over Bramblewick and the road north.
    const t = state.time * 0.045;
    state.cam.x = 1250 + Math.sin(t) * 420;
    state.cam.y = 2320 + Math.cos(t * 0.8) * 260;
    state.cam.zoom = 0.74;
    p.x = 1050; p.y = 2660; p.aimAngle = -Math.PI / 2; p.dir = 1;
    state.horse.x = 1180; state.horse.y = 2660;
    return;
  }
  if (state.screen !== 'play' || state.showMap || state.showHelp) return;

  // Aim follows the mouse; movement is keyboard, so both hands play.
  const mouseWorldX = state.cam.x + (input.mouse.x / window.innerWidth - 0.5) * (VIEW.width / state.cam.zoom);
  const mouseWorldY = state.cam.y + (input.mouse.y / window.innerHeight - 0.5) * (VIEW.height / state.cam.zoom);
  if (!shot) p.aimAngle = Math.atan2(mouseWorldY - p.y, mouseWorldX - p.x);

  const axis = state.dialogue ? { x: 0, y: 0, moving: false } : input.axis();
  p.moving = axis.moving;
  const sprint = input.sprinting() && p.stamina > 1 && axis.moving;
  let speed = PLAYER.walkSpeed;
  if (p.mode === 'horse') speed = sprint ? PLAYER.horseSpeed * 1.28 : PLAYER.horseSpeed;
  else if (p.mode === 'boat') speed = PLAYER.boatSpeed;
  else if (sprint) speed = PLAYER.sprintSpeed;

  if (sprint && p.mode !== 'boat') p.stamina = Math.max(0, p.stamina - dt * (p.mode === 'horse' ? 11 : 24));
  else p.stamina = Math.min(p.maxStamina, p.stamina + dt * 17);

  p.swingCd = Math.max(0, p.swingCd - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.invulnerable = Math.max(0, p.invulnerable - dt);

  let vx = axis.x * speed + p.vx;
  let vy = axis.y * speed + p.vy;
  if (p.dashT > 0) {
    p.dashT -= dt;
    vx += Math.cos(p.aimAngle) * 620;
    vy += Math.sin(p.aimAngle) * 620;
    burst(p.x, p.y - 20, 'rgba(180,230,220,0.9)', 1, 30);
  }
  p.vx *= 0.8; p.vy *= 0.8;

  const radius = p.mode === 'horse' ? 30 : PLAYER.radius;
  const nx = p.x + vx * dt, ny = p.y + vy * dt;
  if (canStand(state.world, nx, p.y, radius, p.mode)) p.x = nx;
  if (canStand(state.world, p.x, ny, radius, p.mode)) p.y = ny;
  if (axis.moving) {
    p.dir = axis.x < -0.08 ? -1 : axis.x > 0.08 ? 1 : p.dir;
    p.angle = Math.atan2(axis.y, axis.x);
    p.walkPhase += dt * (p.mode === 'horse' ? (sprint ? 15 : 10.5) : sprint ? 13 : 10);
    if (p.mode === 'horse') {
      state.horse.x = p.x; state.horse.y = p.y; state.horse.dir = p.dir;
      if (Math.floor(state.time * 7) !== Math.floor((state.time - dt) * 7)) {
        burst(p.x - p.dir * 34, p.y + 4, 'rgba(217,188,133,0.9)', 2, 46);
      }
    }
    if (p.mode === 'boat' && Math.floor(state.time * 5) !== Math.floor((state.time - dt) * 5)) {
      burst(p.x, p.y + 14, 'rgba(255,255,255,0.9)', 3, 40);
    }
  }

  // Gentle health recovery near a lit beacon or in a village plaza.
  const resting = BEACONS.some((b) => state.beaconsLit.includes(b.id) && dist(p.x, p.y, b.x, b.y) < 190)
    || VILLAGES.some((v) => dist(p.x, p.y, v.x, v.y) < 250);
  if (resting && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + dt * 2.2);

  collect();
  discover();
  const found = nearestInteractable();
  state.prompt = found ? found.prompt : '';

  // Camera follows with a look toward the aim.
  const lookX = p.x + Math.cos(p.aimAngle) * 70;
  const lookY = p.y + Math.sin(p.aimAngle) * 46;
  state.cam.x += (lookX - state.cam.x) * Math.min(1, dt * 4.2);
  state.cam.y += (lookY - state.cam.y) * Math.min(1, dt * 4.2);

  state.saveT += dt;
  if (state.saveT > 6) { state.saveT = 0; saveGame(); }
  audio.update(dt, state.darkness > 0.4);
}

function handleActions(actions, input) {
  if (!actions) return;
  audio.unlock();
  if (actions & ACT_MUTE) toast(audio.toggleMute() ? 'Sound off (N)' : 'Sound on (N)', 2.2);
  if (state.screen === 'title') {
    if (actions & (ACT_CONFIRM | ACT_ATTACK)) {
      state.screen = 'play';
      state.cam.zoom = 0.92;
      state.cam.x = state.player.x; state.cam.y = state.player.y;
      toast(currentQuest(state).text, 6);
      announce('Ember Vale. ' + currentQuest(state).text);
    }
    return;
  }
  if (state.screen === 'dead') {
    if (actions & (ACT_CONFIRM | ACT_ATTACK)) {
      const p = state.player;
      p.hp = p.maxHp; p.x = 1050; p.y = 2660; p.mode = 'foot';
      p.coins = Math.max(0, p.coins - 10);
      state.cam.x = p.x; state.cam.y = p.y;
      state.screen = 'play';
      toast('You wake in Bramblewick, lantern still lit. (-10 coins)', 5);
    }
    return;
  }
  if (state.screen === 'victory') {
    if (actions & (ACT_CONFIRM | ACT_ATTACK)) {
      state.screen = 'play';
      toast('The vale is lit. Free roam: 24 shards, 6 chests, 9 landmarks await.', 7);
    }
    return;
  }
  if (actions & ACT_MAP) { state.showMap = !state.showMap; state.showHelp = false; }
  if (actions & ACT_HELP) { state.showHelp = !state.showHelp; state.showMap = false; }
  if (actions & ACT_PAUSE) {
    if (state.showMap || state.showHelp) { state.showMap = false; state.showHelp = false; }
    else state.screen = state.screen === 'paused' ? 'play' : 'paused';
  }
  if (state.screen !== 'play' || state.showMap || state.showHelp) return;
  if (actions & ACT_INTERACT) interact();
  if (actions & ACT_ATTACK) {
    if (state.dialogue) state.dialogue = null;
    else swingSword();
  }
  if (actions & ACT_DASH) {
    const p = state.player;
    if (p.dashCd === 0 && p.mode === 'foot' && p.stamina > 14) {
      p.dashT = 0.17; p.dashCd = 0.85; p.stamina -= 14;
      p.invulnerable = Math.max(p.invulnerable, 0.24);
    }
  }
  if (actions & ACT_HEAL) {
    const p = state.player;
    if (p.herbs > 0 && p.hp < p.maxHp) {
      p.herbs -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 38);
      floater(p.x, p.y - 96, '+38 health', '#8ce6a0');
      burst(p.x, p.y - 40, '#8ce6a0', 16, 110);
      audio.pickup();
    } else if (p.herbs === 0) toast('No moonherbs left — gather ❀ herbs in the wilds.', 3);
  }
}

function draw() {
  renderer.draw(state);
  const g = canvas.getContext('2d');
  const { view } = renderer;
  g.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
  if (state.screen === 'title') {
    drawTitle(g, state);
    return;
  }
  drawHud(g, state);
  if (state.showMap) drawWorldMap(g, state);
  else if (state.showHelp) {
    drawOverlayScreen(g, 'How to play', [
      'WASD / arrows — move        Mouse — aim        Click / F — sword',
      'Shift — sprint or gallop        Space — dash        E — talk, ride, sail, light',
      'M — parchment map        1 — eat a moonherb        P — pause        N — sound',
      'Follow the gold route through six chapters. Ride Bramble from the',
      'Bramblewick paddock, sail from any dock, and rest by lit beacons',
      'or in village plazas to recover. Progress saves in this browser.',
    ], 'Press H or Esc to return to the vale');
  } else if (state.screen === 'paused') {
    drawOverlayScreen(g, 'Paused', [
      currentQuest(state).title,
      currentQuest(state).text,
      `${state.shards}/24 shards · ${state.beaconsLit.length}/4 beacons · ${state.discovered.length}/9 landmarks`,
    ], 'Press P to keep walking the route');
  } else if (state.screen === 'dead') {
    drawOverlayScreen(g, 'The lantern dims…', [
      'The Wardens find you and carry you home.',
      'Your route, shards and beacons are safe.',
    ], 'Press Enter to wake in Bramblewick');
  } else if (state.screen === 'victory') {
    drawOverlayScreen(g, '✦ The Vale Is Lit ✦', [
      'Four beacons answer the Crystal Spire, and starlight',
      'runs down the lantern route from Frostwatch to the sea.',
      `${state.shards}/24 shards · ${state.player.coins} coins · ${state.discovered.length}/9 landmarks found`,
      'The roads are yours now, Warden.',
    ], 'Press Enter to free-roam Ember Vale');
  }
}

if (shot) {
  stageShot(shot, state);
  updateLight();
  let painted = 0;
  const paint = () => {
    draw();
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  loadGame();
  updateLight();
  const input = createInput(canvas);
  window.addEventListener('wheel', (event) => {
    if (state.screen !== 'play') return;
    state.cam.zoom = clamp(state.cam.zoom * (event.deltaY < 0 ? 1.09 : 0.92), 0.6, 1.4);
  }, { passive: true });
  announce('Ember Vale. Press Enter to begin the lantern route.');
  let accumulator = 0;
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    handleActions(input.takeActions(), input);
    while (accumulator >= STEP) {
      stepWorld(STEP, input);
      accumulator -= STEP;
    }
    draw();
  };
  requestAnimationFrame(frame);
}
