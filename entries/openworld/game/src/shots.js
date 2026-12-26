// Screenshot scenes behind ?shot=cover|village|map|night. Each stages a
// real moment of play — riding the lantern route, talking in the plaza,
// reading the parchment map, fighting wisps by a lit beacon — using the
// game's own state, so the frame is exactly what a player would see.

function place(state, x, y, aimAngle, zoom) {
  state.player.x = x; state.player.y = y;
  state.player.aimAngle = aimAngle;
  state.player.dir = Math.cos(aimAngle) < 0 ? -1 : 1;
  state.cam.x = x; state.cam.y = y; state.cam.zoom = zoom;
}

function burst(state, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    state.particles.push({
      x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 40,
      life: 0.9, maxLife: 0.9, size: 4, color,
    });
  }
}

export function stageShot(name, state) {
  state.screen = 'play';
  state.showMap = false;
  state.dialogue = null;
  state.toast = ''; state.toastT = 0;
  state.player.hp = 86; state.player.stamina = 78;
  state.player.coins = 124; state.player.herbs = 3;
  state.weather = 'fair';

  if (name === 'village') {
    state.questIndex = 0; state.shards = 0;
    state.dayT = 0.4;
    state.player.mode = 'foot';
    place(state, 1050, 2620, -Math.PI / 2, 0.92);
    const elder = state.npcs.find((n) => n.id === 'elder');
    elder.x = 1050; elder.y = 2548; elder.dir = 1;
    const baker = state.npcs.find((n) => n.id === 'baker');
    baker.x = 930; baker.y = 2600;
    const pip = state.npcs.find((n) => n.id === 'child');
    pip.x = 1170; pip.y = 2590; pip.dir = -1;
    state.horse.x = 1240; state.horse.y = 2700; state.horse.dir = -1;
    state.dialogue = {
      name: 'Elder Maren',
      line: 'The lanterns went dark one by one, Warden. Gather five shards from the meadows, then ride the gold route to the lighthouse.',
      npcId: 'elder', index: 0,
    };
    state.discovered = ['lighthouse'];
    return;
  }

  if (name === 'map') {
    state.questIndex = 5; state.shards = 14;
    state.beaconsLit = ['beacon-lighthouse', 'beacon-windmill'];
    state.dayT = 0.44;
    state.player.mode = 'horse';
    place(state, 2280, 1350, -0.5, 0.85);
    state.discovered = ['lighthouse', 'windmill', 'castle', 'eldertree', 'ruins', 'stonecircle', 'lake'];
    state.showMap = true;
    return;
  }

  if (name === 'night') {
    state.questIndex = 5; state.shards = 19;
    state.beaconsLit = ['beacon-lighthouse', 'beacon-windmill', 'beacon-spire'];
    state.dayT = 0.86; // deep night
    state.player.mode = 'foot';
    state.player.hp = 72;
    place(state, 3000, 1830, -0.65, 0.76);
    state.cam.x = 3050; state.cam.y = 1780;
    state.player.swingT = 0.13;
    state.player.moving = true;
    state.player.walkPhase = 2.2;
    const wisps = state.enemies.filter((e) => e.kind === 'wisp');
    wisps.slice(0, 3).forEach((wisp, i) => {
      wisp.alive = true; wisp.hp = wisp.maxHp - i * 12;
      wisp.x = 3090 + i * 95; wisp.y = 1660 + (i % 2) * 130;
    });
    burst(state, 3100, 1620, '#ffd873', 16);
    burst(state, 3060, 1720, '#8ce6ff', 10);
    state.floaters.push({ x: 3140, y: 1560, text: 'Beacon lit!', color: '#ffd873', life: 1.4 });
    state.discovered = ['lighthouse', 'windmill', 'castle', 'spire', 'lake', 'ruins'];
    return;
  }

  // Cover: riding Bramble up the lantern route toward Windmill Hill,
  // quest tracker, minimap and the gold route all in frame.
  state.questIndex = 1; state.shards = 3;
  state.dayT = 0.42;
  state.player.mode = 'horse';
  state.player.moving = true;
  state.player.walkPhase = 1.4;
  place(state, 1500, 2260, Math.atan2(1780 - 2260, 1900 - 1500), 0.74);
  state.cam.x = 1650; state.cam.y = 1960; // frame rider, road and windmill together
  state.horse.x = state.player.x; state.horse.y = state.player.y;
  const slimes = state.enemies.filter((e) => e.kind === 'slime');
  slimes.slice(0, 2).forEach((slime, i) => {
    slime.alive = true;
    slime.x = 1760 + i * 130; slime.y = 2050 - i * 90;
  });
  state.discovered = ['lighthouse', 'windmill'];
  state.floaters.push({ x: 1720, y: 2060, text: '◆ Shard nearby!', color: '#ffd873', life: 1.5 });
}
