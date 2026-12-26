// Ember Vale tuning: world size, speeds, day length and the palette.

export const WORLD = { width: 5200, height: 3800 };
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const DAY_SECONDS = 420; // one full day-night cycle
export const SAVE_KEY = 'ember-vale.save.v1';

export const PLAYER = {
  radius: 16, walkSpeed: 235, sprintSpeed: 355, horseSpeed: 560,
  boatSpeed: 330, maxHp: 100, maxStamina: 100,
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const PALETTE = {
  ink: '#1c2430', parchment: '#f3e5c3', parchmentDark: '#d9c08d',
  gold: '#f2c94c', ember: '#ff8a3d', teal: '#2ec4b6', rose: '#e5534b',
  panel: 'rgba(18,24,34,0.82)', panelEdge: 'rgba(243,229,195,0.55)',
  text: '#f7efdb', muted: '#c9bfa5',
};
