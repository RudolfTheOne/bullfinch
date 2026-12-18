// Visual themes. Both share one matte, colourless frame; colour appears only where it carries music
// (crystals, the river ribbon, a thin accent on each tile). The dark–light axis reads by light: a dark
// chord is deep and does not glow, a bright one lights up like a lamp.
//
// A theme holds
//   colors  the colour roles (same keys as DEFAULT_COLORS; the sampler edits them per theme)
//   ramp    'light' (luminance ramp) | 'velvet' (three zones); see colors.js
//   scene   numbers and inks for the stage renderer (floor, tiles, glow, crystal material, skew)

export const THEMES = {
  analog: {
    name: 'Analog',
    colors: {
      indigo: '#4b7381',     // dark: cool steel / sage, low light (oklch 0.53 0.05 220)
      turquoise: '#a8a49c',  // middle: quiet warm grey (0.72 0.012 85)
      amber: '#ffc35a',      // light: amber lamp (0.86 0.145 78)
      crimson: '#f0574e',    // dramatic tension: red LED
      resolved: '#7bcc98',   // ● green LED
      loop: '#76bfcb',       // ↻ cyan LED
      question: '#e6e1d6',   // → paper white: "leads on" is a direction, not a warning
      drift: '#95928d',      // … grey
      anchor: '#ebe7df',     // paper
    },
    ramp: 'light',
    scene: {
      skew: 0.08,
      floorTop: '#1a1917', floorFront: '#201e1c', floorSide: '#121110',
      floorTint: 0.35,
      gemDeep: '#1b1a18', gemDeeper: '#0e0d0c', ghostFill: 'rgba(20,19,17,0.8)',
      overlay: '#0b0a09', chip: '#1a1917', markBg: '#151412', labelStroke: '#12100f',
      tile: { fill: 0.07, fillSel: 0.16, stroke: 0.22 },
      aura: { core: 0.9, min: 0.12 },
      drop: { width: 1.4, opacity: 0.85, ring: 0.14 },
      river: { glow: 8, glowOpacity: 0.12, core: 2.4, coreOpacity: 0.9 },
      innerLight: 'bright',          // light inside the crystal: only bright chords ('all': every chord)
    },
  },
};

THEMES.velvet = {
  ...THEMES.analog,
  name: 'Velvet',
  colors: {
    ...THEMES.analog.colors,
    indigo: '#6375be',     // velvet indigo at z = 0.40 (oklch 0.58 0.115 272); deeper toward the front
    turquoise: '#6ca99e',  // sea teal / sage in the middle (0.69 0.065 182)
    amber: '#ffbd64',      // gold and amber at the back (0.85 0.135 70): amber, not lemon
  },
  ramp: 'velvet',
  scene: { ...THEMES.analog.scene, aura: { core: 0.9, min: 0.3 }, innerLight: 'all' },
};
export const THEME_IDS = ['velvet', 'analog']; // menu order: default first
export const DEFAULT_THEME = 'velvet';
let currentId = DEFAULT_THEME;
export function themeId() { return currentId; }
export function theme() { return THEMES[currentId]; }
export function setThemeId(id) {
  currentId = THEMES[id] ? id : DEFAULT_THEME;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = currentId;
  }
  return currentId;
}
