// The 2.5D stage. SVG, redrawn from the view model.
//   X (floor, to the right) = time in beats, tile width = chord length
//   Z (floor depth)         = brightness: dark in front, light at the back; colour = same value
//   Y (height)              = tension; the tonic lies on the floor
//   light in the crystal    = texture: point → disc → disc with a corona
// Shadows and tiles on the floor tell where a chord stands in time and depth.

import { colors, atmosphere, rgba, phraseColor } from './colors.js';
import { theme } from './theme.js';
import { t } from '../i18n/strings.js';
import { noteName } from '../engine/pitch.js';
import { QUALITIES } from '../engine/chords.js';
import { keyName, keysEqual } from '../engine/keys.js';
import { mixOklch } from './colors.js';

/** Depth of the floor's front edge: a margin in front of the darkest chords (z ≈ 0.08) so their tiles never touch it. */
export const FRONT = -0.2;
export const GEO = { ox: 150, dxz: 64, dyz: -118, dyh: -150, liftPx: 7, tileDz: 0.065, r: 16, top: 34 };

export function makeGeometry({ ppb = 40, totalBeats = 16, height = 440, lift = 0, extraRight = 0, minBeats = 8, rightPad = 210, lead = 0, chords = 0 } = {}) {
  const g = { ...GEO, ppb, height, lift, totalBeats, lead };
  // lead = beats of room left of bar 1 for the previous section's last chord (drawn as a real crystal).
  g.ox = GEO.ox + lead * ppb;
  // Many chords on a narrow stage: smaller crystals and names, so that neighbours stay apart.
  const spacing = chords ? totalBeats * ppb / chords : 80;
  g.r = GEO.r * Math.max(0.6, Math.min(1, spacing / 62));
  g.dense = spacing < 54;
  // Height and depth scale with the stage height so the map fits smaller screens.
  // The back row (z ≈ 1) with full tension (h = 1) plus labels must fit under the top:
  // shrink the depth/height scale to the stage, and grow the stage only if that is not enough.
  const room = h => h - 84 - 62;
  const span = 1.08 * -GEO.dyz + -GEO.dyh;
  const k = Math.max(0.36, Math.min(1.15, height / 390, room(height) / span));
  g.dyz = GEO.dyz * k; g.dyh = GEO.dyh * k; g.k = k;
  g.height = height = Math.max(height, Math.ceil(84 + 62 + span * k));
  g.oy = height - 84;
  g.width = g.ox + Math.max(totalBeats, minBeats) * ppb + g.dxz + rightPad + extraRight;
  // Floor slope along time (theme): the platform runs slightly forward to the right. Capped so long
  // sections stay on screen.
  const span0 = (Math.max(totalBeats, minBeats) + 4) * ppb + extraRight;
  g.skew = Math.min(theme().scene.skew || 0, 110 / Math.max(1, span0));
  if (g.skew) g.height = height = height + Math.ceil(g.skew * span0);
  g.P = (beat, z, h = 0, lift = g.lift) => ({
    x: g.ox + beat * ppb + z * g.dxz,
    y: g.oy - lift * g.liftPx + z * g.dyz + h * g.dyh + beat * ppb * g.skew,
  });
  return g;
}

/** The mark of the playing position, on its own so that it can move without the rest. */
export function stagePlayhead(g, beat) {
  const a = g.P(beat, FRONT), b = g.P(beat, 1.08);
  return `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" stroke="#fff" stroke-width="2" opacity="0.75"/><circle cx="${f(a.x)}" cy="${f(a.y)}" r="4" fill="#fff"/>`;
}

/**
 * Width (in beats) of the slot where suggestions for the next chord stand: the chord's length, but at
 * least ~75 px per suggestion on screen, so five options for one bar do not cover each other when the
 * whole section is zoomed out. It is still one slot (with a caption), not several bars.
 */
export function slotSpan(beats, ppb, n = 5) {
  return Math.max(beats, Math.ceil((40 + 75 * n) / ppb * 2) / 2);
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f = n => n.toFixed(1);

let gradId = 0;

/** Under the name of a neighbouring section: the key, or the change of key, into the later one. Opens the transition window. */
function joinLabel(x, y, join) {
  if (!join) return '';
  const same = keysEqual(join.from, join.to), text = (same ? keyName(join.to) : keyName(join.from) + ' → ' + keyName(join.to)) + ' ▾', w = text.length * 6.6 + 14;
  return `<g class="join-chip${same ? '' : ' on'}" data-trans="${join.si}" data-tip="${esc(t('trans.portTip'))}"><rect x="${f(x - w / 2)}" y="${f(y - 11)}" width="${f(w)}" height="17" rx="8.5"/><text x="${f(x)}" y="${f(y + 1.5)}" text-anchor="middle">${esc(text)}</text></g>`;
}

/** Crystal outline points around (x, y). slim: a narrower, sharper crystal for diminished chords. */
function gemPoints(x, y, r, slim = false) {
  const a = r * (slim ? 0.64 : 0.88), b = r * (slim ? 1.34 : 1.18), c = r * (slim ? 0.34 : 0.42);
  return [[x, y - b], [x + a, y - c], [x + a, y + c], [x, y + b], [x - a, y + c], [x - a, y - c]];
}
const pts = arr => arr.map(p => f(p[0]) + ',' + f(p[1])).join(' ');

/**
 * Draw one crystal with aura (texture), column, tile, shadow. Returns svg strings by layer.
 * n: node, P: geometry, opts: { selected, playing, ghost, dim, scale, id }
 */
function crystal(n, g, x, y, ground, opts = {}) {
  const c = colors();
  const th = theme().scene;
  const col = atmosphere(n.z);
  // A bright chord glows like a lamp, a dark one hardly at all.
  const zl = Math.max(0, Math.min(1, n.z ?? 0.5));
  const gmin = th.aura.min ?? 0.12;
  const glow = th.aura.core * (gmin + (1.07 - gmin) * zl ** 1.4);
  // Diminished = slim crystal; another bass = a small bass tag under the crystal.
  const slim = !!n.eff && QUALITIES[n.eff.q]?.family === 'dim';
  const bassName = n.eff?.bass ? noteName(n.eff.bass) : null;
  const r = (opts.scale ?? 1) * g.r;
  const id = 'cg' + (gradId++);
  const out = { aura: '', gem: '', label: '' };
  const ghost = !!opts.ghost;
  const tex = n.tex ?? 0;
  const top = 0.3 + 0.55 * zl;
  out.aura += `<defs><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${col}" stop-opacity="${f2(top)}"/><stop offset="55%" stop-color="${th.gemDeep}" stop-opacity="0.95"/><stop offset="100%" stop-color="${th.gemDeeper}"/></linearGradient></defs>`;
  {
    // Texture as three shapes of light: simple = a point (tight core), warm = a disc with a visible edge,
    // ethereal = that disc plus a wide corona. Its strength stays readable on dark chords; brightness
    // shows separately as the core and the light inside the crystal.
    const hk = ghost ? 0.5 : 1;
    const core = `<radialGradient id="${id}a"><stop offset="0%" stop-color="${col}" stop-opacity="${f2(0.75 * glow)}"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
    const dop = 0.34 + 0.16 * zl;
    const disc = `<radialGradient id="${id}h"><stop offset="40%" stop-color="${col}" stop-opacity="${f2(dop)}"/><stop offset="80%" stop-color="${col}" stop-opacity="${f2(dop * 0.8)}"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
    const corona = `<radialGradient id="${id}w"><stop offset="48%" stop-color="${col}" stop-opacity="0"/><stop offset="74%" stop-color="${col}" stop-opacity="${f2(dop * 0.75)}"/><stop offset="86%" stop-color="${col}" stop-opacity="${f2(dop * 0.3)}"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
    out.aura += `<defs>${core}${tex >= 1 ? disc : ''}${tex >= 2 ? corona : ''}</defs>`;
    if (tex >= 2) out.aura += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 50 * r / GEO.r)}" fill="url(#${id}w)" opacity="${hk}"/>`;
    if (tex >= 1) out.aura += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 20 * r / GEO.r)}" fill="url(#${id}h)" opacity="${hk}"/>`;
    out.aura += `<circle class="aura${opts.playing ? ' pulse' : ''}" cx="${f(x)}" cy="${f(y)}" r="${f(r + (tex === 0 ? 7 : 10))}" fill="url(#${id}a)" opacity="${hk}"/>`;
  }
  // Gem.
  const gp = (rr) => gemPoints(x, y, rr, slim);
  const P = gp(r);
  const dash = n.outOfKey ? ' stroke-dasharray="4 2.5"' : '';
  const stroke = col;
  if (n.dramatic) {
    out.gem += `<polygon class="crimson pulse" points="${pts(gp(r + 5))}" fill="none" stroke="${c.crimson}" stroke-width="2.6"/>`;
  }
  if (n.sus) {
    // Open crystal: hollow, outline not closed.
    out.gem += `<polygon points="${pts(P)}" fill="${rgba(col, ghost ? 0.08 : 0.16)}" stroke="none"/>`;
    const open = [P[1], P[2], P[3], P[4], P[5], [P[0][0] - r * 0.25, P[0][1] + r * 0.2]];
    out.gem += `<polyline points="${pts(open)}" fill="none" stroke="${col}" stroke-width="${opts.selected ? 3 : 2.4}" stroke-linejoin="round"${dash}/>`;
    out.gem += `<circle cx="${f(x)}" cy="${f(y)}" r="${r * 0.28}" fill="${col}" opacity="0.9"/>`;
    if (opts.selected) out.gem += `<polygon points="${pts(gp(r + 2))}" fill="none" stroke="#fff" stroke-width="1" opacity="0.6"/>`;
  } else {
    if (opts.selected) out.gem += `<polygon points="${pts(gp(r + 3.5))}" fill="none" stroke="#fff" stroke-width="1.2" opacity="0.85"/>`;
    out.gem += `<polygon points="${pts(P)}" fill="${ghost ? th.ghostFill : `url(#${id}f)`}" stroke="${stroke}" stroke-width="${ghost ? 1.6 : 2}"${ghost ? ' stroke-dasharray="4 3"' : dash}/>`;
    // Facets, in the chord's colour.
    if (!ghost) {
      out.gem += `<polygon points="${pts([P[0], P[1], [x, y - r * 0.1], P[5]])}" fill="${col}" opacity="0.38"/>`;
      out.gem += `<polyline points="${pts([P[5], [x, y - r * 0.1], P[1]])}" fill="none" stroke="${col}" stroke-opacity="0.9" stroke-width="1"/>`;
      out.gem += `<line x1="${f(x)}" y1="${f(y - r * 0.1)}" x2="${f(x)}" y2="${f(P[3][1])}" stroke="${col}" stroke-opacity="0.45" stroke-width="1"/>`;
      // Glass: light inside a bright crystal (a lamp), none in a dark one. Velvet: a dark crystal keeps
      // its own cool inner light (paler and cooler than its colour), a bright one glows warm.
      if (zl > 0.5) {
        const gid = id + 'g', k = (zl - 0.5) / 0.5;
        out.gem += `<defs><radialGradient id="${gid}" cy="0.58"><stop offset="0%" stop-color="${col}" stop-opacity="${f2(0.85 * k)}"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient></defs>`
          + `<polygon points="${pts(gp(r * 0.86))}" fill="url(#${gid})"/>`;
      }
      if (th.innerLight === 'all' && zl <= 0.5) {
        const gid = id + 'c', cool = mixOklch(col, '#dce4ff', 0.35);
        out.gem += `<defs><radialGradient id="${gid}" cy="0.6" r="0.55"><stop offset="0%" stop-color="${cool}" stop-opacity="${f2(0.55 - 0.25 * zl)}"/><stop offset="100%" stop-color="${cool}" stop-opacity="0"/></radialGradient></defs>`
          + `<polygon points="${pts(gp(r * 0.8))}" fill="url(#${gid})"/>`;
      }
      // Glass: a sharp specular edge on the upper-left facet; brighter chords catch more light.
      out.gem += `<polyline points="${pts([[P[5][0] + 2, P[5][1] - 1], [P[0][0] - 1, P[0][1] + 3]])}" fill="none" stroke="#fff" stroke-opacity="${f2(0.25 + 0.55 * zl)}" stroke-width="1.4" stroke-linecap="round"/>`;
    }
  }
  if (n.home && !ghost) out.gem += `<text x="${f(x)}" y="${f(y + 5)}" text-anchor="middle" class="gem-glyph" fill="${col}">⌂</text>`;
  // Inversion / passing bass: a small tag with the bass note hangs under the crystal's tip.
  if (bassName) {
    const by = P[3][1] + 9, w = 9 + bassName.length * 6;
    out.gem += `<g class="bass-tag"><rect x="${f(x - w / 2)}" y="${f(by - 7)}" width="${f(w)}" height="13" rx="6.5" fill="${th.chip}" stroke="${c.anchor}" stroke-opacity="0.7" stroke-width="1"/>`
      + `<text x="${f(x)}" y="${f(by + 3)}" text-anchor="middle" class="bass-glyph" fill="${c.anchor}">${esc(bassName)}</text></g>`;
  }
  // Name above the crystal, numeral under the name: the dashed line down to the floor stays free.
  // (Below the crystal only when asked: a suggestion whose name would sit on a neighbouring suggestion.)
  const ly = opts.labelBelow ? y + r * 1.18 + 14 + (bassName ? 14 : 0) : y - r * (slim ? 1.34 : 1.18) - (g.dense && !opts.selected ? 7 : 18);
  out.label += `<text x="${f(x)}" y="${f(ly)}" text-anchor="middle" class="chord-name${opts.selected ? ' sel' : ''}${ghost ? ' ghost' : ''}">${esc(n.name)}</text>`;
  if (!ghost && opts.scale !== 0.7 && (!g.dense || opts.selected)) out.label += `<text x="${f(x)}" y="${f(ly + 12)}" text-anchor="middle" class="roman" fill="${mixLight(col)}">${esc(n.roman)}</text>`;
  return out;
}

const f2 = n => (Math.round(n * 100) / 100).toString();

function mixLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  const L = v => Math.round(v + (255 - v) * 0.45);
  return `rgb(${L(r)},${L(gg)},${L(b)})`;
}

/**
 * Render the stage.
 * m = { view, geometry, sel: {part, idx} | null, ghosts: [suggestion…] | null, ghostFrom: node | null,
 *       preview: candidate | null, previewKeep: the preview is a played chord that a click keeps, playing: {part, idx} | null, playBeat, hoverGhost, appendable }
 * ghosts: insertion branches after ghostFrom; the rest of the section moves right (insertion preview).
 * preview: one replacement candidate drawn in the selected chord's own slot, linked to both
 *          neighbours, the current crystal faded. Nothing moves and the section keeps its length.
 */
export function renderStage(m) {
  gradId = 0;
  const { view, geometry: g } = m;
  const c = colors();
  const th = theme().scene;
  const P = g.P;
  const L = { under: '', floor: '', tiles: '', shadows: '', river: '', columns: '', aura: '', gems: '', labels: '', marks: '', ports: '', overlay: '', ghosts: '', top: '', portTop: '' };
  const total = Math.max(view.totalBeats, view.totalBeats ? 4 : 8);
  // While branches are open after a chord in the middle, the rest of the section moves right
  // to make room: the gap is where the new chord will land (insertion preview).
  const ghostOn = !!(m.ghosts?.length && m.ghostFrom);
  const fromNode = ghostOn ? view.body.find(n => n.part === m.ghostFrom.part && n.idx === m.ghostFrom.idx) : null;
  const gapAt = fromNode ? fromNode.startBeat + fromNode.beats : null;
  const isShifted = n => !!fromNode && n.startBeat >= gapAt - 1e-9;
  const hasAfter = !!fromNode && view.body.some(isShifted);
  // Ghost placement first (it only depends on where the selected chord ends), so the gap can hold all of them.
  const placed = [];
  let maxEnd = 0;
  const slotBeats = ghostOn ? slotSpan(Math.max(...m.ghosts.map(s => s.chord.beats || 4)), g.ppb, m.ghosts.length) : 0;
  if (ghostOn) {
    // Insert: ghosts grow after the selected chord. Replace: they stand in the selected chord's own
    // slot, which widens for the preview (the current crystal stays there, faded, as an obstacle).
    const fromEnd = fromNode ? gapAt : 0;
    maxEnd = fromEnd + slotBeats;
    // All suggestions are options for the same slot (the next chord), so they all stand inside it. Each
    // one, best first, takes the spot nearest the middle with the least overlap; depth and height keep
    // their meaning, only the position within the slot moves.
    const items = m.ghosts.map((s, i) => ({ s, i })).sort((a, b) => b.s.score - a.s.score);
    const pad = Math.min(0.5, slotBeats / 4), lo = fromEnd + pad, hi = fromEnd + slotBeats - pad, mid = (lo + hi) / 2;
    const spots = [];
    for (let k = 0, n = Math.max(1, Math.round((hi - lo) / 0.125)); k <= n; k++) spots.push(lo + (hi - lo) * k / n);
    spots.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    const overlap = (a, b) => Math.max(0, g.r * 2.8 - Math.hypot(a.x - b.x, a.y - b.y)) * 3
      + Math.max(0, 46 - Math.abs(a.y - b.y)) * Math.max(0, 70 - Math.abs(a.x - b.x)) / 40;
    for (const it of items) {
      let best = null;
      for (const center of spots) {
        const air = P(center, it.s.z, it.s.tension);
        const cost = placed.reduce((sum, p) => sum + overlap(p.air, air), 0);
        if (!best || cost < best.cost - 1e-6) best = { center, air, cost };
        if (cost === 0) break;
      }
      placed.push({ ...it, center: best.center, air: best.air, ground: P(best.center, it.s.z) });
    }
  }
  // The rest of the section moves right by exactly the new chord's length: where it will land.
  const gapBeats = !hasAfter ? 0 : slotBeats;
  const sb = n => n.startBeat + (isShifted(n) ? gapBeats : 0);
  const endBeat = total + gapBeats;

  // ---------------------------------------------------------------- old tonic layer
  if (view.lift > 0) {
    const q = [P(-0.6, FRONT, 0, 0), P(endBeat + 0.4, FRONT, 0, 0), P(endBeat + 0.4, 1.08, 0, 0), P(-0.6, 1.08, 0, 0)];
    L.under += `<polygon points="${pts(q.map(p => [p.x, p.y]))}" fill="${rgba(c.indigo, 0.05)}" stroke="${rgba(c.indigo, 0.45)}" stroke-dasharray="5 5"/>`;
    // Below the bar numbers, also when the platform is raised only a little.
    L.under += `<text x="${f(q[0].x + 8)}" y="${f(Math.max(q[0].y + 16, P(-0.6, FRONT).y + 52))}" class="axis-label">${esc(t('stage.oldLayer', { key: view.homeLabel }))}</text>`;
    // Struts from old layer to the raised platform.
    for (const bt of [-0.6, endBeat + 0.4]) for (const z of [FRONT, 1.08]) {
      const a = P(bt, z, 0, 0), b = P(bt, z, 0);
      L.under += `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y + 12)}" stroke="${rgba(c.amber, 0.35)}" stroke-dasharray="2 3"/>`;
    }
  }

  // ---------------------------------------------------------------- platform
  const fl = [P(-0.6, FRONT), P(endBeat + 0.4, FRONT), P(endBeat + 0.4, 1.08), P(-0.6, 1.08)];
  const thick = 12;
  L.floor += `<defs><linearGradient id="floorGrad" gradientUnits="userSpaceOnUse" x1="${f(fl[0].x)}" y1="${f(fl[0].y)}" x2="${f(fl[3].x)}" y2="${f(fl[3].y)}">
    <stop offset="0%" stop-color="${rgba(c.indigo, 0.3 * th.floorTint)}"/><stop offset="55%" stop-color="${rgba(c.turquoise, 0.09 * th.floorTint)}"/><stop offset="100%" stop-color="${rgba(th.floorTint < 1 ? c.amber : c.turquoise, 0.14 * th.floorTint)}"/></linearGradient></defs>`;
  L.floor += `<polygon points="${pts([[fl[0].x, fl[0].y], [fl[1].x, fl[1].y], [fl[1].x, fl[1].y + thick], [fl[0].x, fl[0].y + thick]])}" fill="${th.floorFront}" stroke="${view.lift ? rgba(c.amber, 0.5) : 'rgba(255,255,255,0.12)'}"/>`;
  L.floor += `<polygon points="${pts([[fl[1].x, fl[1].y], [fl[2].x, fl[2].y], [fl[2].x, fl[2].y + thick], [fl[1].x, fl[1].y + thick]])}" fill="${th.floorSide}" stroke="rgba(255,255,255,0.07)"/>`;
  L.floor += `<polygon points="${pts(fl.map(p => [p.x, p.y]))}" fill="${th.floorTop}"/>`;
  L.floor += `<polygon points="${pts(fl.map(p => [p.x, p.y]))}" fill="url(#floorGrad)" stroke="${view.lift ? rgba(c.amber, 0.55) : 'rgba(255,255,255,0.16)'}" stroke-width="1.2" data-act="bg"/>`;
  // Bar strips and beat ticks.
  // The grid follows the music's time: while a slot is open in the middle, bars after it move right
  // with the chords and the slot itself has no bar numbers (it is one chord, however wide it is drawn).
  const mt = (x, after = false) => (hasAfter && (x > gapAt + 1e-9 || (after && x >= gapAt - 1e-9)) ? x + gapBeats : x);
  const musicEnd = hasAfter ? endBeat - gapBeats : endBeat;
  const bars = Math.ceil(musicEnd / 4);
  for (let b = 0; b < bars; b++) {
    const s0 = b * 4, s1 = Math.min(musicEnd, s0 + 4);
    const segs = hasAfter && s0 < gapAt - 1e-9 && s1 > gapAt + 1e-9 ? [[s0, gapAt, false], [gapAt, s1, true]] : [[s0, s1, true]];
    if (b % 2) for (const [u0, u1, aft] of segs) {
      const x0 = mt(u0, aft && u0 >= gapAt - 1e-9), x1 = mt(u1);
      const q = [P(x0, FRONT), P(x1, FRONT), P(x1, 1.08), P(x0, 1.08)];
      L.floor += `<polygon points="${pts(q.map(p => [p.x, p.y]))}" fill="#ffffff" fill-opacity="0.022" pointer-events="none"/>`;
    }
    const a = P(mt(s0, true), FRONT), bk = P(mt(s0, true), 1.08);
    L.floor += `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(bk.x)}" y2="${f(bk.y)}" stroke="rgba(255,255,255,${b === 0 ? 0.16 : 0.09})" pointer-events="none"/>`;
    const lab = P(mt(s0 + 2), FRONT);
    L.floor += `<text x="${f(lab.x)}" y="${f(lab.y + thick + 15)}" text-anchor="middle" class="bar-num">${b + 1}</text>`;
    for (let k = 1; k < 4 && s0 + k < musicEnd; k++) {
      const tk = P(mt(s0 + k, true), FRONT);
      L.floor += `<line x1="${f(tk.x)}" y1="${f(tk.y)}" x2="${f(tk.x)}" y2="${f(tk.y + 4)}" stroke="rgba(255,255,255,0.18)"/>`;
    }
  }
  // Depth lanes.
  for (const z of [0.25, 0.5, 0.75]) {
    const a = P(-0.6, z), b = P(endBeat + 0.4, z);
    L.floor += `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 7" pointer-events="none"/>`;
  }
  // Axis words sit at the floor's corners (front = dark, back = light), the home label between them.
  const A0 = -0.6 - (g.lead || 0);   // the axis stands left of the previous section's stub
  const aDark = P(A0, FRONT), aLight = P(A0, 1.08), aBase = P(A0, 1.08), aTop = P(A0, 1.08, 1);
  L.floor += `<text x="${f(aDark.x - 8)}" y="${f(aDark.y + 12)}" text-anchor="end" class="axis-key" data-tip="${esc(t('stage.brightTip'))}" fill="${mixLight(c.indigo)}">${esc(t('stage.dark'))} ↙</text>`;
  const lightX = aLight.x - 8;
  L.floor += `<text x="${f(lightX)}" y="${f(aLight.y - 2)}" text-anchor="end" class="axis-key" data-tip="${esc(t('stage.brightTip'))}" fill="${c.amber}">${esc(t('stage.light'))} ↗</text>`;
  L.floor += `<line x1="${f(aBase.x)}" y1="${f(aBase.y)}" x2="${f(aTop.x)}" y2="${f(aTop.y)}" stroke="${rgba(c.crimson, 0.4)}" stroke-dasharray="2 4"/>`;
  for (const h of [0.5, 1]) { const p = P(A0, 1.08, h); L.floor += `<line x1="${f(p.x - 4)}" y1="${f(p.y)}" x2="${f(p.x + 4)}" y2="${f(p.y)}" stroke="${rgba(c.crimson, 0.5)}"/>`; }
  L.floor += `<text x="${f(aTop.x - 8)}" y="${f(Math.max(13, aTop.y + 4))}" text-anchor="end" class="axis-key" data-tip="${esc(t('stage.tensionTip'))}" fill="${mixLight(c.crimson)}">${esc(t('stage.tension'))} ▲</text>`;
  // Where the tonic sits on the floor.
  const homeZ = view.homeZ ?? null;
  if (homeZ != null) {
    const hp = P(-0.32, homeZ);
    L.floor += `<g class="home-tile"><polygon points="${pts([[hp.x - 14, hp.y + 3], [hp.x + 6, hp.y + 3], [hp.x + 13, hp.y - 7], [hp.x - 7, hp.y - 7]])}" fill="${rgba(c.resolved, 0.18)}" stroke="${c.resolved}"/>`
      + `<text x="${f(hp.x - 1)}" y="${f(hp.y + 1)}" text-anchor="middle" class="home-glyph">⌂</text>`
      + `<text x="${f(Math.min(hp.x - 18, P(A0, homeZ).x - 8))}" y="${f(hp.y + 1)}" text-anchor="end" class="axis-label" fill="${c.resolved}">${esc(t('stage.home'))}: ${esc(view.tonicName)}</text></g>`;
  }
  if (view.lift > 0) {
    L.floor += `<text x="${f(fl[1].x)}" y="${f(fl[1].y + thick + 30)}" text-anchor="end" class="axis-label" fill="${c.amber}">${esc(t('stage.lifted', { key: view.keyLabel, n: view.lift }))}</text>`;
  }

  // ---------------------------------------------------------------- nodes
  const all = [];
  const place = n => {
    const center = sb(n) + n.beats / 2;
    return { n, center, ground: P(center, n.z), air: P(center, n.z, n.tension), zOff: 0 };
  };
  const body = view.body.map(place);
  all.push(...body);
  const isSel = n => m.sel && m.sel.part === n.part && m.sel.idx === n.idx;
  const isPlay = n => m.playing && m.playing.part === n.part && m.playing.idx === n.idx;

  // Tiles (width = length) with resize handles; tonic badge.
  for (const p of all) {
    const n = p.n, z = n.z + p.zOff, col = atmosphere(n.z);
    const x0 = sb(n) + 0.06, x1 = sb(n) + n.beats - 0.06;
    const q = [P(x0, z - g.tileDz), P(x1, z - g.tileDz), P(x1, z + g.tileDz), P(x0, z + g.tileDz)];
    const sel = isSel(n);
    const tl = th.tile;
    // A matte, nearly neutral tile with the chord's colour only as a thin front edge.
    const tileFill = rgba(sel ? '#ffffff' : col, sel ? 0.1 : tl.fill);
    const tileStroke = sel ? '#fff' : `rgba(255,255,255,${tl.stroke})`;
    L.tiles += `<g class="tile${sel ? ' sel' : ''}" data-act="chord" data-part="${n.part}" data-idx="${n.idx}">`
      + `<polygon points="${pts(q.map(v => [v.x, v.y]))}" fill="${tileFill}" stroke="${tileStroke}" stroke-width="${sel ? 1.6 : 1}"${n.outOfKey ? ' stroke-dasharray="4 3"' : ''}/>`;
    L.tiles += `<line x1="${f(q[0].x + 2)}" y1="${f(q[0].y)}" x2="${f(q[1].x - 2)}" y2="${f(q[1].y)}" stroke="${col}" stroke-width="2" stroke-linecap="round" opacity="0.9"/>`;
    const hA = P(x1, z - g.tileDz), hB = P(x1, z + g.tileDz);
    L.tiles += `</g><line class="resize" data-act="resize" data-part="${n.part}" data-idx="${n.idx}" x1="${f(hA.x)}" y1="${f(hA.y + 2)}" x2="${f(hB.x)}" y2="${f(hB.y - 2)}" stroke="${sel ? '#fff' : 'rgba(255,255,255,0.35)'}" stroke-width="${sel ? 4 : 2}" stroke-linecap="round"/>`;
    if (n.home) { const hp = P(x0 + 0.25, z); L.tiles += `<text x="${f(hp.x + 4)}" y="${f(hp.y + 3)}" class="tile-glyph">⌂</text>`; }
    if (n.bridge) { const hp = P(x0 + 0.3, z - g.tileDz); L.tiles += `<text x="${f(hp.x)}" y="${f(hp.y + 11)}" class="tile-glyph bridge">⇄</text>`; }
  }

  // Floor shadow of the river.
  const lines = [body];
  for (const line of lines) {
    if (line.length < 2) continue;
    let d = `M ${f(line[0].ground.x)} ${f(line[0].ground.y)}`;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1].ground, b = line[i].ground, mx = (a.x + b.x) / 2;
      d += ` C ${f(mx)} ${f(a.y)}, ${f(mx)} ${f(b.y)}, ${f(b.x)} ${f(b.y)}`;
    }
    L.shadows += `<path d="${d}" fill="none" stroke="rgba(0,0,0,0.5)" stroke-width="11" stroke-linecap="round" opacity="0.7"/>`;
    L.shadows += `<path d="${d}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.2" stroke-dasharray="3 5"/>`;
  }
  // Crystal shadows on their tiles (bigger and softer the higher the crystal floats).
  for (const p of all) {
    const s = 1 + p.n.tension * 0.6;
    L.shadows += `<ellipse cx="${f(p.ground.x)}" cy="${f(p.ground.y)}" rx="${f(13 * s)}" ry="${f(5 * s)}" fill="rgba(0,0,0,${f(0.55 - p.n.tension * 0.2)})"/>`;
    // A bright chord throws a pool of warm light on the floor under it, a dark one none.
    const zl = Math.max(0, Math.min(1, p.n.z)), id = 'pl' + (gradId++), col = atmosphere(p.n.z);
    if (zl > 0.45) L.shadows += `<defs><radialGradient id="${id}"><stop offset="0%" stop-color="${col}" stop-opacity="${(0.42 * (zl - 0.45) / 0.55).toFixed(2)}"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/></radialGradient></defs>`
      + `<ellipse cx="${f(p.ground.x)}" cy="${f(p.ground.y)}" rx="${f(30 + 12 * zl)}" ry="${f(10 + 4 * zl)}" fill="url(#${id})"/>`;
  }

  // Height above the floor (tension): a drop line from the crystal to the floor and a ring where it
  // lands, in the chord's colour (crimson when dramatic).
  for (const p of all) {
    const n = p.n;
    if (n.tension < 0.03) continue;
    const col = n.dramatic ? c.crimson : atmosphere(n.z);
    const dr = th.drop, dop = n.dramatic ? Math.max(0.85, dr.opacity) : dr.opacity;
    const dw = n.dramatic ? Math.max(1.4, dr.width) : dr.width;
    // Brightest at the crystal and fading toward the floor.
    const lid = 'dl' + (gradId++);
    L.columns += `<defs><linearGradient id="${lid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(p.air.y + g.r)}" x2="0" y2="${f(p.ground.y)}"><stop offset="0%" stop-color="${col}" stop-opacity="${f2(dop)}"/><stop offset="100%" stop-color="${col}" stop-opacity="${f2(dop * 0.45)}"/></linearGradient></defs>`;
    L.columns += `<line x1="${f(p.ground.x)}" y1="${f(p.ground.y)}" x2="${f(p.air.x)}" y2="${f(p.air.y + g.r)}" stroke="url(#${lid})" stroke-width="${dw}"${n.dramatic ? ' stroke-dasharray="5 3"' : ''}/>`;
    L.columns += `<ellipse cx="${f(p.ground.x)}" cy="${f(p.ground.y)}" rx="13" ry="4.6" fill="${rgba(col, dr.ring)}" stroke="${col}" stroke-width="1.2" opacity="${f2(dop * 0.8)}"/>`;
    L.columns += `<circle cx="${f(p.ground.x)}" cy="${f(p.ground.y)}" r="1.8" fill="${col}" opacity="${f2(dop)}"/>`;
  }

  // River of voices between consecutive crystals.
  const connect = (a, b) => {
    const va = a.n.voicing, vb = b.n.voicing;
    if (!va || !vb) return;
    const ca = atmosphere(a.n.z), cb = atmosphere(b.n.z);
    const id = 'rv' + (gradId++);
    L.river += `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(a.air.x)}" y1="0" x2="${f(b.air.x)}" y2="0"><stop offset="0%" stop-color="${ca}"/><stop offset="100%" stop-color="${cb}"/></linearGradient></defs>`;
    // One ribbon per step: a soft glow and a bright core in the gradient of the two chords. Which voices
    // move and which stay is in the piano roll.
    const x1 = a.air.x + g.r * 0.9, x2 = b.air.x - g.r * 0.9, mx = (x1 + x2) / 2;
    const d = `M ${f(x1)} ${f(a.air.y)} C ${f(mx)} ${f(a.air.y)}, ${f(mx)} ${f(b.air.y)}, ${f(x2)} ${f(b.air.y)}`;
    const rv = th.river;
    L.river += `<path d="${d}" fill="none" stroke="url(#${id})" stroke-width="${rv.glow}" stroke-opacity="${rv.glowOpacity}" stroke-linecap="round"/>`;
    L.river += `<path d="${d}" fill="none" stroke="url(#${id})" stroke-width="${rv.core}" stroke-opacity="${rv.coreOpacity}" stroke-linecap="round"/>`;
    // While the music plays, light runs along the ribbon.
    if (m.playBeat != null && m.playBeat >= 0) L.river += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${rv.core}" stroke-opacity="0.55" stroke-dasharray="3 22" stroke-linecap="round" class="river-live"/>`;
    const pairs = vb.pairs?.length ? vb.pairs : [];
    const held = pairs.filter(([m0, m1]) => m0 === m1).length;
    if (held && !g.dense) {
      // On the ribbon itself, at the first point along it that is clear of every chord name and crystal.
      const bez = u => { const v = 1 - u; return [v * v * v * x1 + 3 * v * v * u * mx + 3 * v * u * u * mx + u * u * u * x2, v * v * v * a.air.y + 3 * v * v * u * a.air.y + 3 * v * u * u * b.air.y + u * u * u * b.air.y]; };
      const clear = ([x, y]) => all.every(p => {
        const w = Math.max(26, (p.n.name || '').length * 4.2 + 6);
        const inLabel = Math.abs(x - p.air.x) < w + 10 && y > p.air.y - g.r * 1.18 - 34 && y < p.air.y - g.r * 1.18 + 2;
        const inGem = Math.hypot(x - p.air.x, y - p.air.y) < g.r + 12;
        return !inLabel && !inGem;
      });
      const [ax, ay] = [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8].map(bez).find(clear) || bez(0.5);
      // One small bar per held note across the ribbon, the same sign as in the piano roll.
      const n = Math.min(held, 4), gap = 4, h0 = ay - (n - 1) * gap / 2;
      let bars = '';
      for (let k = 0; k < n; k++) bars += `<rect x="${f(ax - 7)}" y="${f(h0 + k * gap - 1.2)}" width="14" height="2.4" rx="1.2" fill="${c.anchor}" stroke="${th.labelStroke}" stroke-width="0.8"/>`;
      L.marks += `<g class="anchor-mark clamp"><title>${esc(t('stage.anchorTip', { n: held }))}</title>${bars}<rect x="${f(ax - 10)}" y="${f(h0 - 6)}" width="20" height="${f((n - 1) * gap + 12)}" fill="transparent"/></g>`;
    }
  };
  for (let i = 1; i < body.length; i++) connect(body[i - 1], body[i]);

  // Phrase ends at the end of each line.
  const exitAt = (ex) => {
    return body.length ? body[body.length - 1] : null;
  };
  const drawn = new Set();
  for (const ex of view.exits) {
    const p = exitAt(ex);
    if (!p) continue;
    const key = ex.state + (ex.repeat ? 'r' : '');
    if (drawn.has(key)) continue;
    drawn.add(key);
    const col = phraseColor(ex.state);
    if (ex.state === 'resolved') {
      L.shadows += `<ellipse cx="${f(p.ground.x)}" cy="${f(p.ground.y)}" rx="30" ry="11" fill="${rgba(col, 0.2)}" stroke="${col}" stroke-width="1.4"/>`;
    } else if (ex.state === 'loop' && body.length) {
      // From under the last chord back to under the first, below the bar numbers on the floor's front edge.
      const below = q => { const e = P(q.center, FRONT); return { x: e.x, y: e.y + thick + 30 }; };
      const f0 = below(body[0]), l0 = below(p), yb = Math.max(f0.y, l0.y) + 18;
      L.under += `<path d="M ${f(l0.x)} ${f(l0.y)} C ${f(l0.x + 20)} ${f(yb + 14)}, ${f(f0.x - 20)} ${f(yb + 14)}, ${f(f0.x)} ${f(f0.y)}" fill="none" stroke="${col}" stroke-width="2.2" stroke-dasharray="7 5" opacity="0.85" class="flow"/>`;
      L.under += `<text x="${f((f0.x + l0.x) / 2)}" y="${f(yb + 26)}" text-anchor="middle" class="axis-label" fill="${col}">${esc(t('stage.portLoop'))}</text>`;
    }
  }

  // ---------------------------------------------------------------- ports (transitions between sections)
  if (view.prevPort) {
    // The previous section's last chord: a real, dimmed crystal on a short stub of floor left of bar 1,
    // named, with the section name under it. Click the crystal to hear it, the name to go there.
    const pp = view.prevPort, Lb = g.lead || 1.2, xc = -0.6 - Lb / 2 - 0.1, lift = view.lift + (pp.liftDelta || 0);
    const gp = P(xc, pp.z, 0, lift), ap = P(xc, pp.z, pp.tension, lift);
    const s0 = -0.6 - Lb + 0.05, s1 = -0.75;
    const stub = [P(s0, FRONT), P(s1, FRONT), P(s1, 1.08), P(s0, 1.08)];
    L.floor += `<polygon points="${pts(stub.map(p => [p.x, p.y]))}" fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.14)" stroke-dasharray="4 4" pointer-events="none"/>`;
    const capP = P((s0 + s1) / 2, FRONT);
    L.ports += `<text x="${f(capP.x)}" y="${f(capP.y + 22)}" text-anchor="middle" class="port-link" data-act="port" data-side="prev">${esc(t('stage.portPrevSec', { name: pp.secName }))}</text>`;
    L.ports += joinLabel(capP.x, capP.y + 39, pp.join);
    if (pp.tension > 0.03) L.ports += `<line x1="${f(gp.x)}" y1="${f(gp.y)}" x2="${f(ap.x)}" y2="${f(ap.y + g.r)}" stroke="${atmosphere(pp.z)}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.6"/>`;
    const node = { z: pp.z, tension: pp.tension, dramatic: false, sus: false, outOfKey: false, tex: 0, name: pp.name, roman: pp.roman || '' };
    const cr = crystal(node, g, ap.x, ap.y, gp, {});
    // Above the dimming overlay: when branches open from it, it is their origin and must stay visible.
    L.portTop += `<g class="port-gem" data-act="portplay" opacity="${m.ghosts?.length ? 1 : 0.8}"><title>${esc(t('stage.portPlay', { chord: pp.name, name: pp.secName }))}</title>${cr.aura}${cr.gem}${cr.label}<circle cx="${f(ap.x)}" cy="${f(ap.y)}" r="${g.r + 6}" fill="transparent"/></g>`;
    if (body.length) L.ports += `<path d="M ${f(ap.x + g.r)} ${f(ap.y)} C ${f(ap.x + 40)} ${f(ap.y)}, ${f(body[0].air.x - 40)} ${f(body[0].air.y)}, ${f(body[0].air.x - g.r)} ${f(body[0].air.y)}" fill="none" stroke="${atmosphere(pp.z)}" stroke-width="1.4" stroke-dasharray="2 4" opacity="0.6"/>`;
  }
  // How the section ends, in words, on an arrow from the last chord to where the music goes next:
  // the next section's first chord (a playable crystal on a floor stub) or, at the end of the song, nothing.
  const finalExit = view.exits[view.exits.length - 1];
  const lastP = body[body.length - 1];
  // Branches opened after the last chord already show what can come next: the next section steps aside.
  const branchesAtEnd = ghostOn && fromNode && lastP && fromNode.idx === lastP.n.idx;
  if (view.nextPort && !branchesAtEnd) {
    const np = view.nextPort, lift = view.lift + (np.liftDelta || 0);
    // Past the "+ chord" marker (end + 0.7 beats), with room for the arrow between them.
    const xc = endBeat + Math.max(2.6, 100 / g.ppb);
    const gp = P(xc, np.z, 0, lift), ap = P(xc, np.z, np.tension, lift);
    const s0 = xc - Math.max(0.6, 26 / g.ppb), s1 = xc + Math.max(0.6, 26 / g.ppb);
    const stub = [P(s0, FRONT), P(s1, FRONT), P(s1, 1.08), P(s0, 1.08)];
    L.floor += `<polygon points="${pts(stub.map(p => [p.x, p.y]))}" fill="rgba(255,255,255,0.025)" stroke="rgba(255,255,255,0.14)" stroke-dasharray="4 4" pointer-events="none"/>`;
    const capP = P((s0 + s1) / 2, FRONT);
    L.ports += `<text x="${f(capP.x)}" y="${f(capP.y + 22)}" text-anchor="middle" class="port-link" data-act="port" data-side="next">${esc(t('stage.portNextSec', { name: np.secName }))}</text>`;
    L.ports += joinLabel(capP.x, capP.y + 39, np.join);
    if (np.tension > 0.03) L.ports += `<line x1="${f(gp.x)}" y1="${f(gp.y)}" x2="${f(ap.x)}" y2="${f(ap.y + g.r)}" stroke="${atmosphere(np.z)}" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.6"/>`;
    const node = { z: np.z, tension: np.tension, dramatic: false, sus: false, outOfKey: false, tex: 0, name: np.name, roman: np.roman || '' };
    const cr = crystal(node, g, ap.x, ap.y, gp, {});
    L.portTop += `<g class="port-gem" data-act="portplay" data-side="next" opacity="0.8" data-tip="${esc(t('stage.portPlayNext', { chord: np.name, name: np.secName }))}">${cr.aura}${cr.gem}${cr.label}<circle cx="${f(ap.x)}" cy="${f(ap.y)}" r="${g.r + 6}" fill="transparent"/></g>`;
    if (lastP && finalExit) L.ports += exitArrow(lastP.air, ap, finalExit, t('stage.exitTo', { state: t('phrase.' + finalExit.state), name: np.secName }), g);
  } else if (!view.nextPort && lastP && finalExit && finalExit.state !== 'loop') {
    const to = { x: lastP.air.x + 120, y: lastP.air.y };
    L.ports += exitArrow(lastP.air, to, finalExit, t('stage.exitEnd', { state: t('phrase.' + finalExit.state) }), g, false);
  }

  // ---------------------------------------------------------------- crystals (back to front)
  const order = [...all].sort((a, b) => b.n.z - a.n.z);
  for (const p of order) {
    const cr = crystal(p.n, g, p.air.x, p.air.y, p.ground, { selected: isSel(p.n), playing: isPlay(p.n) });
    const attrs = `data-act="chord" data-part="${p.n.part}" data-idx="${p.n.idx}"`;
    L.aura += cr.aura;
    L.gems += `<g class="gem${isSel(p.n) ? ' sel' : ''}${isPlay(p.n) ? ' playing' : ''}" ${attrs}>${cr.gem}<circle cx="${f(p.air.x)}" cy="${f(p.air.y)}" r="${g.r + 6}" fill="transparent"/></g>`;
    L.labels += `<g ${attrs} class="lbl">${cr.label}</g>`;
    // The chord the right hand of a MIDI keyboard changes: a small keyboard in the colour of paper.
    if (m.keyboardOn && m.keyboardOn.part === p.n.part && m.keyboardOn.idx === p.n.idx)
      L.marks += `<g class="kb-mark" pointer-events="none" transform="translate(${f(p.air.x + g.r * 0.9)},${f(p.air.y - g.r * 1.25)})"><title>${esc(t('keys.stageMark'))}</title>`
        + `<rect width="14" height="9" rx="1.5" fill="${c.anchor}"/>` + [4, 7, 10].map(v => `<line x1="${v}" y1="0" x2="${v}" y2="5.5" stroke="#12100f" stroke-width="1.3"/>`).join('') + '</g>';
  }

  // "+ chord" at the end of the section, when nothing is open (insert after the last chord).
  if (m.appendable && !ghostOn && all.length) {
    const lastLine = body;
    const last = lastLine[lastLine.length - 1];
    const ab = sb(last.n) + last.n.beats + 0.7;
    const gp = P(ab, 0.02), ap = P(ab, 0.02, 0.1);
    L.top += `<g class="append" data-act="append"><title>${esc(t('stage.appendTip'))}</title>`
      + `<line x1="${f(gp.x)}" y1="${f(gp.y)}" x2="${f(ap.x)}" y2="${f(ap.y + 11)}" stroke="rgba(255,255,255,0.35)" stroke-dasharray="2 3"/>`
      + `<circle cx="${f(ap.x)}" cy="${f(ap.y)}" r="11" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.55)" stroke-dasharray="3 3"/>`
      + `<text x="${f(ap.x)}" y="${f(ap.y + 4.5)}" text-anchor="middle" class="append-plus">+</text>`
      + `<text x="${f(ap.x + 16)}" y="${f(ap.y + 4)}" class="append-label">${esc(t('stage.append'))}</text>`
      + `<circle cx="${f(ap.x)}" cy="${f(ap.y)}" r="18" fill="transparent"/></g>`;
  }

  // Playhead.
  if (m.playBeat != null && m.playBeat >= 0) L.top += `<g class="playhead" pointer-events="none">${stagePlayhead(g, m.playBeat)}</g>`;

  // ---------------------------------------------------------------- ghosts
  // Replacement preview (one candidate, in place).
  const selP = m.sel ? all.find(p => isSel(p.n)) : null;
  if (m.preview && selP) {
    const pv = m.preview;
    const line = body;
    const at = line.indexOf(selP);
    const prev = line[at - 1] || null, next = line[at + 1] || null;
    const air = P(selP.center, pv.z + selP.zOff, pv.tension), ground = P(selP.center, pv.z + selP.zOff);
    const col = atmosphere(pv.z);
    L.overlay = `<rect x="0" y="0" width="${g.width}" height="${g.height}" fill="${th.overlay}" opacity="0.45" pointer-events="none"/>`;
    let h = '<g class="preview" pointer-events="none">';
    const link = (a, b, ra, rb) => { const mx = (a.x + b.x) / 2; return `<path d="M ${f(a.x + ra)} ${f(a.y)} C ${f(mx)} ${f(a.y)}, ${f(mx)} ${f(b.y)}, ${f(b.x - rb)} ${f(b.y)}" fill="none" stroke="${col}" stroke-width="4" stroke-opacity="0.85" stroke-dasharray="8 5" stroke-linecap="round"/>`; };
    for (const nb of [prev, next]) if (nb) { const cr = crystal(nb.n, g, nb.air.x, nb.air.y, nb.ground, {}); h += cr.aura + cr.gem + cr.label; }
    // The current chord stays where it is, faded.
    const cur = crystal(selP.n, g, selP.air.x, selP.air.y, selP.ground, {});
    h += `<g opacity="0.28">${cur.gem}</g>`;
    if (prev) h += link(prev.air, air, g.r, g.r);
    if (next) h += link(air, next.air, g.r, g.r);
    // Its slot on the floor, in the candidate's colour.
    const x0 = sb(selP.n) + 0.06, x1 = sb(selP.n) + selP.n.beats - 0.06, z = pv.z + selP.zOff;
    h += `<polygon points="${pts([P(x0, z - g.tileDz), P(x1, z - g.tileDz), P(x1, z + g.tileDz), P(x0, z + g.tileDz)].map(v => [v.x, v.y]))}" fill="${rgba(col, 0.35)}" stroke="${col}" stroke-dasharray="4 3"/>`;
    h += `<line x1="${f(ground.x)}" y1="${f(ground.y)}" x2="${f(air.x)}" y2="${f(air.y + g.r)}" stroke="${pv.dramatic ? c.crimson : col}" stroke-width="2.4" opacity="0.8"/>`;
    const cr = crystal(pv, g, air.x, air.y, ground, { selected: true });
    // A chord played on the keyboard, waiting in place: a click on it keeps it.
    const gem = m.previewKeep ? `<g data-act="keep" pointer-events="visiblePainted" style="cursor:pointer" data-tip="${esc(t('pop.keepTip', { chord: pv.name }))}">${cr.gem}<circle cx="${f(air.x)}" cy="${f(air.y)}" r="${g.r + 6}" fill="transparent"/></g>` : cr.gem;
    h += cr.aura + gem + cr.label + '</g>';
    L.ghosts += h;
  }
  if (m.ghosts?.length && m.ghostFrom) {
    L.overlay = `<rect x="0" y="0" width="${g.width}" height="${g.height}" fill="${th.overlay}" opacity="0.55" data-act="bg"/>`;
    const from = all.find(p => p.n.part === m.ghostFrom.part && p.n.idx === m.ghostFrom.idx);
    // Origin: the selected crystal; in an empty section the previous section's port. The first chord of a song
    // comes from nothing before it: its suggestions stand alone, with no path leading to them.
    let fromAir = null;
    if (from) fromAir = from.air;
    else if (view.prevPort) fromAir = P(-0.6 - (g.lead || 1.2) / 2 - 0.1, view.prevPort.z, view.prevPort.tension, view.lift + (view.prevPort.liftDelta || 0));
    const fromEnd = from ? sb(from.n) + from.n.beats : 0;
    if (from) {
      const cr = crystal(from.n, g, from.air.x, from.air.y, from.ground, { selected: true });
      L.ghosts += cr.aura + `<g data-act="chord" data-part="${from.n.part}" data-idx="${from.n.idx}">${cr.gem}</g>` + cr.label;
    }
    // A name above its crystal must not land on another suggestion's crystal (similar brightness and
    // tension put them on top of each other); then it goes below its own crystal.
    const nameHits = (p) => placed.some(o => o !== p && Math.abs(o.air.x - p.air.x) < 34 + g.r
      && o.air.y + g.r + 4 > p.air.y - g.r * 1.18 - 34 && o.air.y - g.r - 4 < p.air.y - g.r * 1.18 + 2);
    for (const pl of placed) pl.below = nameHits(pl);
    // Where the new chord will land: one slot of its length, with a caption under it, clear of the tags below crystals.
    {
      const s0 = fromEnd, s1 = fromEnd + slotBeats;
      const q = [P(s0, FRONT), P(s1, FRONT), P(s1, 1.08), P(s0, 1.08)];
      L.ghosts += `<polygon points="${pts(q.map(p => [p.x, p.y]))}" fill="rgba(255,255,255,0.045)" stroke="rgba(255,255,255,0.32)" stroke-dasharray="5 5" pointer-events="none"/>`;
      const cap = P((s0 + s1) / 2, FRONT);
      const lowest = Math.max(cap.y + 28, ...placed.filter(p => p.below).map(p => p.air.y + g.r * 1.18 + 26 + 18));
      L.ghosts += `<text x="${f(cap.x)}" y="${f(lowest)}" text-anchor="middle" class="slot-cap" pointer-events="none">${esc(t(fromAir ? 'stage.slotPick' : 'stage.slotFirst', { n: placed.length }))}</text>`;
    }
    for (const { s, i, air, ground, below } of placed.sort((a, b) => b.s.z - a.s.z)) {
      const col = atmosphere(s.z);
      const w = 1.2 + 2.4 * Math.max(0, Math.min(1, s.score));
      const hover = m.hoverGhost === i;
      L.ghosts += `<g class="ghost${hover ? ' hover' : ''}" data-act="ghost" data-i="${i}">`;
      const mx = fromAir && (fromAir.x + air.x) / 2;
      if (fromAir) L.ghosts += `<path d="M ${f(fromAir.x + (from ? g.r : 6))} ${f(fromAir.y)} C ${f(mx)} ${f(fromAir.y)}, ${f(mx)} ${f(air.y)}, ${f(air.x - g.r)} ${f(air.y)}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-opacity="${hover ? 0.75 : 0.42}" stroke-dasharray="7 5" stroke-linecap="round" pointer-events="none"/>`;
      L.ghosts += `<ellipse cx="${f(ground.x)}" cy="${f(ground.y)}" rx="14" ry="5" fill="${rgba(col, 0.18)}" stroke="${rgba(col, 0.5)}" stroke-dasharray="3 3" pointer-events="none"/>`;
      L.ghosts += `<line x1="${f(ground.x)}" y1="${f(ground.y)}" x2="${f(air.x)}" y2="${f(air.y + g.r)}" stroke="${col}" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.5" pointer-events="none"/>`;
      const node = { z: s.z, tension: s.tension, dramatic: s.dramatic, sus: s.sus, outOfKey: s.analysis.kind !== 'diatonic', tex: s.eff.texLevel ?? 1, name: s.name, roman: s.analysis.label, eff: s.eff };
      const cr = crystal(node, g, air.x, air.y, ground, { ghost: true, selected: hover, labelBelow: below });
      L.ghosts += `<g pointer-events="none">${cr.aura}</g>${cr.gem}<g pointer-events="none">${cr.label}</g>`;
      L.ghosts += `<text x="${f(air.x)}" y="${f(below ? air.y + g.r * 1.18 + 26 : air.y - g.r * 1.18 - 7)}" text-anchor="middle" class="ghost-tag" fill="${mixLight(col)}" pointer-events="none">${esc(t(s.tag))}</text>`;
      L.ghosts += `<circle cx="${f(air.x)}" cy="${f(air.y)}" r="${g.r + 8}" fill="transparent"/></g>`;
    }
  }


  return `<svg xmlns="http://www.w3.org/2000/svg" width="${g.width}" height="${g.height}" viewBox="0 0 ${g.width} ${g.height}" class="stage-svg${g.dense ? ' dense' : ''}">
    <rect x="0" y="0" width="${g.width}" height="${g.height}" fill="transparent" data-act="bg"/>
    ${L.under}${L.floor}<g pointer-events="none">${L.shadows}</g>${L.tiles}<g pointer-events="none">${L.columns}${L.river}${L.aura}</g>${L.gems}${L.labels}${L.marks}${L.ports}${L.top}${L.overlay}${L.ghosts}${L.portTop}
  </svg>`;
}


/**
 * The section's ending as an arrow from its last chord toward what follows, with a label in words
 * ("Leads on → Pre-chorus"). Solid when the last chord pulls somewhere, dashed when it does not (drift).
 * The label explains itself on hover and takes you to the next section on click.
 */
function exitArrow(a, b, ex, text, g, link = true) {
  const col = phraseColor(ex.state);
  const x1 = a.x + g.r + 2, y1 = a.y, x2 = b.x - g.r - 6, y2 = b.y;
  const dash = ex.state === 'drift' ? ' stroke-dasharray="4 5"' : '';
  let s = `<path d="M ${f(x1)} ${f(y1)} C ${f(x1 + 30)} ${f(y1)}, ${f(x2 - 30)} ${f(y2)}, ${f(x2)} ${f(y2)}" fill="none" stroke="${col}" stroke-width="1.8"${dash} opacity="0.9"/>`;
  s += `<path d="M ${f(x2 - 7)} ${f(y2 - 4.5)} L ${f(x2)} ${f(y2)} L ${f(x2 - 7)} ${f(y2 + 4.5)}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round" opacity="0.9"/>`;
  const w = Math.round(text.length * 6.4 + 18), h = 20;
  const cx = (x1 + x2) / 2, top = Math.min(y1, y2) - g.r * 1.18 - 56;   // above the chord names
  s += `<g class="exit-chip"${link ? ' data-act="port" data-side="next"' : ''} data-tip="${esc(t(ex.reason))}">`
    + `<rect x="${f(cx - w / 2)}" y="${f(top)}" width="${w}" height="${h}" rx="10" fill="${theme().scene.chip}" stroke="${col}" stroke-width="1.2"/>`
    + `<text x="${f(cx)}" y="${f(top + 14)}" text-anchor="middle" class="exit-label" fill="${col}">${esc(text)}</text></g>`;
  return s;
}

