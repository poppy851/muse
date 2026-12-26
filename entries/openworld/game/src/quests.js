// The Lantern Route: a six-chapter main quest across the whole vale,
// plus discovery and collection side goals tracked in the HUD.
import { BEACONS } from './world-data.js';

export const QUESTS = [
  { id: 'elder', title: 'Chapter 1 · The Dark Lanterns',
    text: 'Speak with Elder Maren in Bramblewick plaza',
    target: { x: 1050, y: 2550, name: 'Bramblewick' } },
  { id: 'shards', title: 'Chapter 2 · Shards of Light',
    text: 'Gather lantern shards in the meadows',
    target: { x: 1900, y: 1780, name: 'Windmill Hill' }, goal: 5 },
  { id: 'keeper', title: 'Chapter 3 · The Lighthouse Keeper',
    text: 'Bring 5 shards to Keeper Odile at Ember Lighthouse',
    target: { x: 660, y: 3260, name: 'Ember Lighthouse' } },
  { id: 'wisps', title: 'Chapter 4 · Thieves of Light',
    text: 'Defeat marsh wisps haunting the shore',
    target: { x: 900, y: 3150, name: 'the marsh shore' }, goal: 3 },
  { id: 'gear', title: 'Chapter 5 · The Miller\'s Gear',
    text: 'Find the brass gear below Windmill Hill, then return it to Miller Fen',
    target: { x: 1780, y: 1920, name: 'below Windmill Hill' } },
  { id: 'beacons', title: 'Chapter 6 · Light the Beacons',
    text: 'Light the four beacons of the vale (press E beside each)',
    target: null, goal: 4 },
  { id: 'spire', title: 'Finale · The Crystal Spire',
    text: 'Climb to the Crystal Spire and wake the starlight',
    target: { x: 3180, y: 1620, name: 'Crystal Spire' } },
  { id: 'done', title: 'The Vale Is Lit',
    text: 'Free roam: find all 24 shards, open every chest, visit every landmark',
    target: null },
];

export const GEAR_SPOT = { x: 1780, y: 1920 };

export function currentQuest(state) {
  return QUESTS[Math.min(state.questIndex, QUESTS.length - 1)];
}

export function questTarget(state) {
  const quest = currentQuest(state);
  if (quest.id === 'beacons') {
    const next = BEACONS.find((b) => !state.beaconsLit.includes(b.id));
    return next ? { x: next.x, y: next.y, name: next.name } : null;
  }
  if (quest.id === 'gear' && state.hasGear) return { x: 1900, y: 1780, name: 'Miller Fen' };
  return quest.target;
}

export function questProgressText(state) {
  const quest = currentQuest(state);
  if (quest.id === 'shards') return `${Math.min(state.shards, 5)} / 5 shards`;
  if (quest.id === 'wisps') return `${Math.min(state.wispsDefeated, 3)} / 3 wisps`;
  if (quest.id === 'beacons') return `${state.beaconsLit.length} / 4 lit`;
  if (quest.id === 'gear') return state.hasGear ? 'Gear in hand — return to the windmill' : 'Search the grass below the windmill';
  return '';
}

/** Advance the story when its condition is met. Returns a toast or null. */
export function checkQuestAdvance(state) {
  const quest = currentQuest(state);
  const advance = (toast) => { state.questIndex += 1; return toast; };
  switch (quest.id) {
    case 'shards':
      if (state.shards >= 5) return advance('Five shards gathered! Take them to Keeper Odile at the lighthouse.');
      break;
    case 'wisps':
      if (state.wispsDefeated >= 3) return advance('The shore is quiet again. Miller Fen needs his brass gear — ride north!');
      break;
    case 'beacons':
      if (state.beaconsLit.length >= 4) return advance('All four beacons burn! The Crystal Spire is answering…');
      break;
    default:
      break;
  }
  return null;
}
