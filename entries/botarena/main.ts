// BotArena entry program (Node 22, standard library only).
// The app is game/: static files that open offline in desktop Chrome with no
// build step and no network request. This program hands the entry in: it
// copies game/ and screenshots/ beside this file to /output and writes
// /output/dossier.json with make.fun's vendored game library, unchanged.
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the app itself with:  node serve.ts   (http://localhost:8080)
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier text 160 KiB, at most 4 screenshots of 256 KiB,
// game/ at most 993 entries / 48 MiB / 1000-byte paths.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('BotArena: game/, screenshots/ and dossier.json written to', out);
} catch (err) {
  console.error('BotArena: buildDossier refused this entry:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
