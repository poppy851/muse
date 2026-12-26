# Ember Vale — Lanterns of the Open Vale

An original open-world adventure for the browser, built for make.fun's
best open world game competition. No build step, no network, no assets:
serve `game/` with any static file server and open `game/index.html`.

Cross a 5200×3800 vale on foot, by horse and by sail: five villages,
nine landmarks, a six-chapter main quest along the lantern route,
day-night and weather, sword combat, NPCs, a parchment world map,
24 hidden lantern shards, chests, and progress saved in the browser.

Controls: WASD move · mouse aim · click/F sword · Shift sprint/gallop ·
Space dash · E talk/ride/sail/light beacons · M map · 1 heal · H help.

Source layout (one job per file): `game/src/world-data.js` geography,
`world-gen.js` terrain and collision, `entities.js` people and creatures,
`quests.js` the lantern route, `render.js` drawing the world, `hud.js`
interface and map, `input.js`, `audio.js`, `shots.js` screenshot scenes,
`main.js` the loop. `main.ts` hands the entry in with the kit's dossier
library in `vendor/`.
