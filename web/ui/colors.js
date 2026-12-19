import { theme } from './theme.js';

// Colour roles: defaults, overridden by the active theme and then by the palette sampler.

export const DEFAULT_COLORS = {
  indigo: '#746cff',    // dark / melancholy (front of the floor)
  turquoise: '#47d7d0', // middle of the dark–light scale
  amber: '#f7be5e',     // light / euphoria (back of the floor)
  crimson: '#ff5d7d',   // dramatic tension: outline + column only
  resolved: '#4ee6a8',  // ● phrase state
  loop: '#5cb8ff',      // ↻
  question: '#b9a2ff',  // ?
  drift: '#9aa3ba',     // …
  anchor: '#f4f6ff',    // common tones
};

export const COLOR_ROLES = Object.keys(DEFAULT_COLORS);

let current = { ...DEFAULT_COLORS };
export function themeDefaults() { return { ...DEFAULT_COLORS, ...theme().colors }; }
/** The values end up in the markup of the stage, so nothing but plain hex colours is accepted. */
export function setColors(over = {}) {
  current = themeDefaults();
  for (const role of COLOR_ROLES) if (/^#[0-9a-f]{6}$/i.test(over[role])) current[role] = over[role];
  applyCss();
}
export function colors() { return current; }

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToHex([r, g, b]) { return '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''); }
export function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * t)); }
export function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }

// OKLCH (Ottosson 2020): blending hue and lightness separately keeps the in-between colours as
// saturated as the ends. A plain RGB blend of turquoise and amber goes through a grey khaki.
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
function toOklch(hex) {
  const [r, g, b] = hexToRgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
export function oklch(L, C, hDeg) { return fromOklch([L, C, hDeg * Math.PI / 180]); }
export function toLch(hex) { const [L, C, h] = toOklch(hex); return [L, C, (h * 180 / Math.PI + 360) % 360]; }
function fromOklch([L, C, h]) {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return rgbToHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam));
}
/** Plain OKLCH blend: lightness, chroma and hue each go straight from a to b (chroma dips through a grey middle). */
export function mixOklch(a, b, t) {
  const A = toOklch(a), B = toOklch(b);
  // A nearly grey end has no meaningful hue: take the other end's.
  if (A[1] < 0.03) A[2] = B[2]; if (B[1] < 0.03) B[2] = A[2];
  let dh = B[2] - A[2];
  if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI;
  return fromOklch([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + dh * t]);
}

/**
 * Analog ramp: lightness rises evenly from the dark end through the middle to the light end; colour
 * strength dips to almost grey in the middle and comes back quickly on the light side, so bright
 * chords read as warm light (a lamp), not as beige.
 */
function lightRamp(c, z) {
  const D = toOklch(c.indigo), M = toOklch(c.turquoise), A = toOklch(c.amber);
  if (z < 0.5) {
    const t = z * 2;
    return fromOklch([D[0] + (M[0] - D[0]) * t, M[1] + (D[1] - M[1]) * (1 - t) ** 1.3, D[2]]);
  }
  const t = (z - 0.5) * 2;
  return fromOklch([M[0] + (A[0] - M[0]) * t, M[1] + (A[1] - M[1]) * t ** 0.55, A[2]]);
}

/**
 * Velvet ramp: three zones where the chords actually stand. Indigo up to 0.40 (minor chords), sea teal
 * around the middle, a short pearl bridge, then gold whose hue turns from champagne to deep amber so
 * neighbouring major chords stay distinguishable. Lightness rises all the way; chroma dips where the
 * hue turns, so the scale never passes through cerulean or lime. Stops derive from three colour roles:
 * indigo = the colour at 0.40, turquoise = 0.50, amber = 0.80.
 */
function velvetRamp(c, z) {
  const [Li, Ci, hi] = toLch(c.indigo), [Lt, Ct, ht] = toLch(c.turquoise), [La, Ca, ha] = toLch(c.amber);
  const S = [
    [0, Li - 0.18, Ci + 0.015, hi + 8],
    [0.40, Li, Ci, hi],
    [0.455, (Li + Lt) / 2 + 0.005, Math.min(Ci, Ct) * 0.75, (hi + ht) / 2 + 4],
    [0.50, Lt, Ct, ht],
    [0.53, Lt + 0.06, Ct * 0.55, ht - 8],                  // pale sea glass
    [0.565, La - 0.02, 0.03, ha + 8],                      // pearl / warm cream: light, barely tinted
    [0.62, La - 0.01, Ca * 0.6, ha + 26],                  // champagne (yellowish)
    [0.70, La, Ca * 0.85, ha + 12],                        // gold
    [0.80, La + 0.005, Ca, ha],                            // amber
    [1, La + 0.01, Ca * 1.12, ha - 14],                    // deep, orange amber
  ];
  let i = 1;
  while (i < S.length - 1 && z > S[i][0]) i++;
  const [z0, L0, C0, h0] = S[i - 1], [z1, L1, C1, h1] = S[i];
  const t = Math.max(0, Math.min(1, (z - z0) / (z1 - z0)));
  return oklch(L0 + (L1 - L0) * t, Math.max(0, C0 + (C1 - C0) * t), h0 + (h1 - h0) * t);
}

export function atmosphere(z) {
  const c = current;
  const zz = Math.max(0, Math.min(1, z));
  // Analog theme: light, not a rainbow. Lightness rises steadily from the dark end through the quiet
  // middle to the lamp; colour strength is lowest in the middle, so the scene has a calm centre.
  return theme().ramp === 'velvet' ? velvetRamp(c, zz) : lightRamp(c, zz);
}

export function phraseColor(state) { return current[state] || current.drift; }

function applyCss() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(current)) root.style.setProperty('--c-' + k, v);
}
