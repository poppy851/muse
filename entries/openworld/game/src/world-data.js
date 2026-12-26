// The geography of Ember Vale: villages, landmarks, roads and water.
// Coordinates are world pixels in a 5200 x 3800 open world.

export const LAKE = { x: 3920, y: 1880, rx: 660, ry: 440 };
export const SEA_Y = 3420;

// The river runs from the northern peaks, through Mirror Lake, to the sea.
export const RIVER = [
  [3520, -40], [3420, 420], [3560, 860], [3380, 1250], [3560, 1560],
  [3820, 1760], [4080, 2050], [4200, 2450], [4080, 2900], [4250, 3300], [4300, 3840],
];

// Roads are the lantern route: every village and landmark can be reached
// on foot or by horse by following them.
export const ROADS = [
  // Bramblewick -> Windmill Hill -> Brightkeep -> Frostwatch
  [[1050, 2550], [1450, 2250], [1900, 1780], [2280, 1350], [2650, 980], [3150, 820], [3720, 760], [4300, 760]],
  // Bramblewick -> Saltmere harbour -> Solace dune market
  [[1050, 2550], [1400, 2900], [2100, 3220], [2850, 3180], [3600, 3080], [4450, 2950]],
  // Bramblewick -> Pinehollow -> Elder Tree
  [[1050, 2550], [950, 1950], [900, 1250], [1050, 850], [1500, 620]],
  // Windmill -> Crystal Spire -> lake dock
  [[1900, 1780], [2500, 1700], [3180, 1620], [3420, 1820]],
  // Bramblewick -> Ember Lighthouse
  [[1050, 2550], [820, 2950], [660, 3260]],
  // Castle -> Observatory -> Frostwatch
  [[2650, 980], [3200, 700], [3680, 660], [4300, 760]],
  // Ruins spur off the harbour road
  [[2400, 3200], [2620, 2780], [2750, 2480]],
  // Stone circle spur
  [[1400, 2900], [1650, 3080], [1780, 3120]],
];

export const VILLAGES = [
  { id: 'bramblewick', name: 'Bramblewick', x: 1050, y: 2550, houses: 9, roof: '#b5542f', wall: '#f0dcb8' },
  { id: 'pinehollow', name: 'Pinehollow', x: 900, y: 1050, houses: 7, roof: '#5d6e46', wall: '#e6d3ac' },
  { id: 'saltmere', name: 'Saltmere Harbour', x: 2100, y: 3220, houses: 8, roof: '#38618c', wall: '#eef0e4' },
  { id: 'solace', name: 'Solace Dune Market', x: 4450, y: 2950, houses: 7, roof: '#c98a3d', wall: '#f6e3bb' },
  { id: 'frostwatch', name: 'Frostwatch Camp', x: 4300, y: 760, houses: 6, roof: '#6b7f96', wall: '#e8e2d2' },
];

export const LANDMARKS = [
  { id: 'lighthouse', name: 'Ember Lighthouse', x: 660, y: 3260, kind: 'lighthouse', blurb: 'Its lamp guides ships and, lately, something stranger.' },
  { id: 'windmill', name: 'Windmill Hill', x: 1900, y: 1780, kind: 'windmill', blurb: 'The great sails grind grain for three villages.' },
  { id: 'castle', name: 'Brightkeep Castle', x: 2650, y: 980, kind: 'castle', blurb: 'Banners of the Lantern Wardens fly here.' },
  { id: 'spire', name: 'Crystal Spire', x: 3180, y: 1620, kind: 'spire', blurb: 'A shard of fallen starlight, humming at dusk.' },
  { id: 'eldertree', name: 'The Elder Tree', x: 1500, y: 620, kind: 'eldertree', blurb: 'Older than the roads. Fireflies nest in its crown.' },
  { id: 'observatory', name: 'Starwatch Observatory', x: 3680, y: 660, kind: 'observatory', blurb: 'Wardens chart the lantern route by starlight.' },
  { id: 'ruins', name: 'Ruins of Aurel', x: 2750, y: 2480, kind: 'ruins', blurb: 'Broken arches of the first beacon keepers.' },
  { id: 'stonecircle', name: 'Stone Circle', x: 1780, y: 3120, kind: 'stones', blurb: 'Nine stones, nine old promises.' },
  { id: 'lake', name: 'Mirror Lake', x: 3920, y: 1880, kind: 'lake', blurb: 'Sail it, fish it, or walk the long way round.' },
];

// The four beacons of the main quest.
export const BEACONS = [
  { id: 'beacon-lighthouse', name: 'Lighthouse Beacon', x: 740, y: 3180 },
  { id: 'beacon-windmill', name: 'Windmill Beacon', x: 1980, y: 1700 },
  { id: 'beacon-castle', name: 'Brightkeep Beacon', x: 2570, y: 1060 },
  { id: 'beacon-spire', name: 'Spire Beacon', x: 3100, y: 1700 },
];

export const DOCKS = [
  { id: 'dock-saltmere', name: 'Saltmere Dock', x: 2250, y: 3360 },
  { id: 'dock-lake', name: 'Mirror Lake Dock', x: 3420, y: 1850 },
  { id: 'dock-solace', name: 'Solace Shore', x: 4620, y: 3320 },
];

export const HORSE_HOME = { x: 1180, y: 2660, name: 'Bramble' };

export function biomeAt(x, y) {
  if (y > SEA_Y) return 'sea';
  const lakeD = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  if (lakeD < 1) return 'lake';
  if (x > 3550 && y < 1250) return 'snow';
  if (x > 3500 && y > 2550 && y <= SEA_Y) return 'desert';
  if (x < 1950 && y < 1650) return 'pine';
  if (y > SEA_Y - 130) return 'beach';
  return 'meadow';
}
