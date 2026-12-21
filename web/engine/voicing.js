// Voice leading: concrete notes for every chord, chosen jointly for the whole sequence (Viterbi), so
// the result is a line and not a list of separate chords.
//
// - Upper voices are matched optimally between neighbours, also when the voice count differs
//   (C → Am9): sorted voices are aligned monotonically, every voice of A goes somewhere and
//   every voice of B comes from somewhere (DTW alignment = minimal total motion, no crossing).
// - Held pitches (anchors) are rewarded.
// - Bass is a separate line with its own smoothness and register.
// - The top voice (soprano) is kept singable: steps are cheap, leaps cost progressively.
// - Penalties: parallel fifths / octaves between the outer voices, close intervals in the low
//   register ("mud" below about E3), minor seconds at the top, register drift.

import { pc, mod } from './pitch.js';
import { chordTones, QUALITIES } from './chords.js';

export const VOICING_DEFAULTS = { center: 64, bassCenter: 43 };
export const MUD_LIMIT = 52; // E3

// ------------------------------------------------------------------ alignment
/** Optimal monotone alignment of two sorted pitch lists. Returns { cost, pairs: [[a,b],...] }. */
export function alignVoices(a, b) {
  const n = a.length, m = b.length;
  if (!n || !m) return { cost: 0, pairs: [] };
  const D = Array.from({ length: n }, () => new Array(m).fill(Infinity));
  const P = Array.from({ length: n }, () => new Array(m).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const c = Math.abs(a[i] - b[j]);
    if (i === 0 && j === 0) { D[i][j] = c; continue; }
    let best = Infinity, from = 0;
    if (i > 0 && j > 0 && D[i - 1][j - 1] < best) { best = D[i - 1][j - 1]; from = 0; }
    if (i > 0 && D[i - 1][j] < best) { best = D[i - 1][j]; from = 1; }
    if (j > 0 && D[i][j - 1] < best) { best = D[i][j - 1]; from = 2; }
    D[i][j] = c + best; P[i][j] = from;
  }
  const pairs = [];
  let i = n - 1, j = m - 1;
  while (i >= 0 && j >= 0) {
    pairs.unshift([a[i], b[j]]);
    if (i === 0 && j === 0) break;
    const f = P[i][j];
    if (f === 0) { i--; j--; } else if (f === 1) i--; else j--;
  }
  return { cost: D[n - 1][m - 1], pairs };
}

// ------------------------------------------------------------------ candidates
const DROP_ORDER = ['5', '1', '11', '9', '13'];

function voiceCount(nTones, tex) {
  if (tex >= 2) return Math.min(5, Math.max(4, nTones));
  if (tex === 1) return 4;
  return nTones <= 3 ? 3 : 4;
}

function toneSets(tones, n, bassIsRoot) {
  // tones: [{p, deg}] unique pcs. Returns arrays of pcs (with doublings) of length n.
  const all = tones.map(t => t);
  const optional = new Set(['5']);
  if (bassIsRoot) optional.add('1');
  let req = all.filter(t => !optional.has(t.deg));
  // Too many required tones: drop by priority.
  for (const d of DROP_ORDER) {
    if (req.length <= n) break;
    if (d === '11' && !all.some(t => t.deg === '13')) continue;
    req = req.filter(t => t.deg !== d);
  }
  if (req.length > n) req = req.slice(0, n);
  const opt = all.filter(t => !req.includes(t));
  const out = [];
  const seen = new Set();
  const push = arr => { const k = arr.map(t => t.p).sort((x, y) => x - y).join(','); if (!seen.has(k)) { seen.add(k); out.push(arr.map(t => t.p)); } };
  // Optional subsets (root / fifth), then doublings of root or fifth.
  const optSubsets = [[]];
  for (const o of opt) for (const s of [...optSubsets]) optSubsets.push([...s, o]);
  for (const s of optSubsets) {
    const base = [...req, ...s];
    if (base.length > n) continue;
    if (base.length === n) { push(base); continue; }
    const isDim = all.some(t => t.deg === 'b5');
    const dbl = all.filter(t => isDim ? t.deg === 'b3' : (t.deg === '1' || t.deg === '5'));
    if (base.length === n - 1) for (const d of dbl) push([...base, d]);
    if (base.length === n - 2) for (const d of dbl) for (const e of dbl) push([...base, d, e]);
    if (!dbl.length && base.length >= 3) push(base);
  }
  if (!out.length) out.push(req.map(t => t.p));
  return out;
}

function staticCost(up, bass, tex, center) {
  let c = 0;
  const mean = up.reduce((s, x) => s + x, 0) / up.length;
  c += Math.abs(mean - center) * 0.22;
  const span = up[up.length - 1] - up[0];
  if (tex === 0) c += span * 0.06;
  if (tex >= 2 && span < 12) c += (12 - span) * 0.15;
  const all = [bass, ...up];
  for (let i = 0; i + 1 < all.length; i++) {
    const lo = all[i], g = all[i + 1] - lo;
    if (lo < MUD_LIMIT && g < 5) c += 4;
    if (lo < 48 && g < 7) c += 4;
    if (lo < 55 && g <= 2) c += 2.5;
  }
  const g0 = up[0] - bass;
  if (g0 < 3) c += 3;
  if (g0 > 24) c += 1.2;
  const top = up.length > 1 ? up[up.length - 1] - up[up.length - 2] : 3;
  if (top === 1) c += 3;
  // A minor second between inner voices in the middle register sounds like a cluster, not a colour.
  for (let i = 0; i + 1 < up.length - 1; i++) if (up[i + 1] - up[i] === 1 && up[i] < 67) c += 1.4;
  for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) if (up[j] - up[i] === 13) c += 1.5;
  // Prefer wider spacing at the bottom than at the top.
  if (up.length >= 3 && up[1] - up[0] < up[up.length - 1] - up[up.length - 2] - 2) c += 0.6;
  return c;
}

const candCache = new Map();
const MAX_CANDS = 36;

/** Candidate voicings of one (effective) chord: [{ bass, up, cost }]. */
export function candidates(ch, { tex = 1, center = VOICING_DEFAULTS.center, bassCenter = VOICING_DEFAULTS.bassCenter } = {}) {
  const tones = [];
  for (const t of chordTones(ch)) { const p = pc(t); if (!tones.some(x => x.p === p)) tones.push({ p, deg: t.deg }); }
  const bassPc = pc(ch.bass || ch.root);
  const key = tones.map(t => t.p + ':' + t.deg).join() + '|' + bassPc + '|' + tex + '|' + center + '|' + bassCenter;
  if (candCache.has(key)) return candCache.get(key);
  const n = voiceCount(tones.length, tex);
  const sets = toneSets(tones, n, !ch.bass);
  const lo = Math.max(48, center - 12), hi = Math.min(86, center + (tex >= 2 ? 16 : 12));
  const maxSpan = tex >= 2 ? 24 : tex === 1 ? 16 : (n <= 3 ? 12 : 14);
  const ups = new Map();
  for (const set of sets) {
    const opts = set.map(p => { const r = []; for (let m = lo; m <= hi; m++) if (mod(m, 12) === p) r.push(m); return r; });
    const rec = (i, acc) => {
      if (i === opts.length) {
        const s = [...acc].sort((x, y) => x - y);
        for (let k = 1; k < s.length; k++) if (s[k] === s[k - 1]) return;
        if (s[s.length - 1] - s[0] > maxSpan) return;
        for (let k = 1; k < s.length; k++) if (s[k] - s[k - 1] > 12) return;
        ups.set(s.join(','), s);
        return;
      }
      for (const m of opts[i]) { acc.push(m); rec(i + 1, acc); acc.pop(); }
    };
    rec(0, []);
  }
  const basses = [];
  for (let m = 28; m <= 52; m++) if (mod(m, 12) === bassPc) basses.push(m);
  const out = [];
  for (const b of basses) {
    const bc = Math.abs(b - bassCenter) * 0.18 + (b > 50 ? 1 : 0);
    for (const up of ups.values()) {
      if (up[0] <= b) continue;
      out.push({ bass: b, up, cost: bc + staticCost(up, b, tex, center) });
    }
  }
  out.sort((x, y) => x.cost - y.cost);
  // Keep the best per bass so every bass octave survives pruning.
  const byBass = new Map();
  const res = [];
  for (const c of out) {
    const k = byBass.get(c.bass) || 0;
    if (k < Math.ceil(MAX_CANDS / basses.length) + 4) { res.push(c); byBass.set(c.bass, k + 1); }
    if (res.length >= MAX_CANDS * 1.5) break;
  }
  candCache.set(key, res);
  if (candCache.size > 4000) candCache.delete(candCache.keys().next().value);
  return res;
}

// ------------------------------------------------------------------ transition cost
export const VL_WEIGHTS = { move: 0.55, held: 1.3, soprano: 1, bass: 1, parallel: 5 };

export function transitionCost(A, B) {
  const w = VL_WEIGHTS;
  const al = alignVoices(A.up, B.up);
  let c = al.cost * w.move;
  const setA = new Set(A.up);
  let held = 0;
  for (const m of B.up) if (setA.has(m)) held++;
  c -= held * w.held;
  const tA = A.up[A.up.length - 1], tB = B.up[B.up.length - 1];
  const ds = Math.abs(tB - tA);
  c += w.soprano * (ds <= 2 ? ds * 0.4 : 0.8 + (ds - 2) * 0.9 + (ds > 7 ? 2 : 0));
  const db = Math.abs(B.bass - A.bass);
  c += w.bass * (db <= 7 ? db * 0.12 : 0.84 + (db - 7) * 0.5);
  // Parallel perfect fifths / octaves between bass and soprano.
  const iA = mod(tA - A.bass, 12), iB = mod(tB - B.bass, 12);
  if (iA === iB && (iA === 7 || iA === 0) && A.bass !== B.bass && tA !== tB && Math.sign(tB - tA) === Math.sign(B.bass - A.bass)) c += w.parallel;
  return c;
}

export function hasParallelOuter(A, B) {
  const tA = A.up[A.up.length - 1], tB = B.up[B.up.length - 1];
  const iA = mod(tA - A.bass, 12), iB = mod(tB - B.bass, 12);
  return iA === iB && (iA === 7 || iA === 0) && A.bass !== B.bass && tA !== tB && Math.sign(tB - tA) === Math.sign(B.bass - A.bass);
}

// ------------------------------------------------------------------ sequence
function describe(state, prev) {
  const notes = [state.bass, ...state.up];
  if (!prev) return { bass: state.bass, upper: state.up, notes, held: [], bassHeld: false, pairs: [] };
  const setA = new Set(prev.up);
  return {
    bass: state.bass, upper: state.up, notes,
    held: state.up.filter(m => setA.has(m)),
    bassHeld: prev.bass === state.bass,
    pairs: alignVoices(prev.up, state.up).pairs,
  };
}

function asState(v) { return v ? { bass: v.bass, up: v.upper || v.up } : null; }

/**
 * Voice a sequence of effective chords: items = [{ chord, tex }].
 * opts: { prev: voicing before the first chord, next: fixed voicing after the last, center, bassCenter }.
 */
export function voiceSequence(items, opts = {}) {
  if (!items.length) return [];
  const prev = asState(opts.prev), next = asState(opts.next);
  const layers = items.map(it => candidates(it.chord, { tex: it.tex ?? 1, center: opts.center ?? VOICING_DEFAULTS.center, bassCenter: opts.bassCenter ?? VOICING_DEFAULTS.bassCenter }));
  const cost = [], back = [];
  cost[0] = layers[0].map(s => s.cost + (prev ? transitionCost(prev, s) : 0));
  back[0] = layers[0].map(() => -1);
  for (let i = 1; i < layers.length; i++) {
    cost[i] = []; back[i] = [];
    for (let b = 0; b < layers[i].length; b++) {
      let best = Infinity, arg = 0;
      for (let a = 0; a < layers[i - 1].length; a++) {
        const c = cost[i - 1][a] + transitionCost(layers[i - 1][a], layers[i][b]);
        if (c < best) { best = c; arg = a; }
      }
      cost[i][b] = best + layers[i][b].cost; back[i][b] = arg;
    }
  }
  const last = layers.length - 1;
  let bi = 0, bc = Infinity;
  cost[last].forEach((c, k) => { const t = c + (next ? transitionCost(layers[last][k], next) : 0); if (t < bc) { bc = t; bi = k; } });
  const path = [];
  for (let i = last; i >= 0; i--) { path.unshift(layers[i][bi]); bi = back[i][bi]; }
  return path.map((s, i) => describe(s, i === 0 ? prev : path[i - 1]));
}

/**
 * How voiceSequence would voice one more chord at position `at` of a sequence, or in place of the chord there with
 * replace. The cost of reaching each voicing before the place and of going on after it are worked out once, so
 * trying many chords there is cheap. opts: { replace, prev, center, bassCenter } as for voiceSequence.
 * Returns (chord, tex) => voicing.
 */
export function voicingInSlot(items, at, opts = {}) {
  const center = opts.center ?? VOICING_DEFAULTS.center, bassCenter = opts.bassCenter ?? VOICING_DEFAULTS.bassCenter;
  const prev = asState(opts.prev);
  const layer = (chord, tex) => candidates(chord, { tex: tex ?? 1, center, bassCenter });
  const before = items.slice(0, at), after = items.slice(opts.replace ? at + 1 : at);
  // A move never costs less than every held note's reward, so a voicing already reached at a higher cost than the
  // best way found so far plus that reward cannot win: the layers are kept sorted by cost and the search stops there.
  const reward = (a, b) => VL_WEIGHTS.held * Math.min(a.up.length, b.up.length);
  const sorted = (L, costs) => L.map((s, i) => ({ s, c: costs[i] })).sort((x, y) => x.c - y.c);
  const reach = (from, s) => {
    if (!from) return prev ? transitionCost(prev, s) : 0;
    let best = Infinity;
    for (const { s: a, c } of from) {
      if (c - reward(a, s) >= best) break;
      const total = c + pairCost(a, s);
      if (total < best) best = total;
    }
    return best;
  };
  const onward = (to, s) => {
    if (!to) return 0;
    let best = Infinity;
    for (const { s: b, c } of to) {
      if (c - reward(s, b) >= best) break;
      const total = pairCost(s, b) + c;
      if (total < best) best = total;
    }
    return best;
  };
  let from = null;
  for (const it of before) {
    const L = layer(it.chord, it.tex);
    from = sorted(L, L.map(s => s.cost + reach(from, s)));
  }
  let to = null;
  for (let i = after.length - 1; i >= 0; i--) {
    const L = layer(after[i].chord, after[i].tex);
    to = sorted(L, L.map(s => s.cost + onward(to, s)));
  }
  return (chord, tex) => {
    let best = null, bestCost = Infinity;
    for (const s of layer(chord, tex)) {
      const c = reach(from, s) + s.cost + onward(to, s);
      if (c < bestCost) { bestCost = c; best = s; }
    }
    return best ? describe(best, null) : null;
  };
}

/** transitionCost of two candidate voicings, remembered: candidates() hands out the same objects each time. */
const pairCosts = new WeakMap();
function pairCost(a, b) {
  let row = pairCosts.get(a);
  if (!row) pairCosts.set(a, row = new WeakMap());
  let c = row.get(b);
  if (c === undefined) row.set(b, c = transitionCost(a, b));
  return c;
}

/** Best voicing of one chord between fixed neighbours (used by suggestions). */
export function voiceBetween(chord, tex, prevV, nextV, opts = {}) {
  return voiceSequence([{ chord, tex }], { ...opts, prev: prevV, next: nextV })[0];
}

/** Total motion cost between two voicings (for scoring). */
export function motionCost(prevV, v) {
  if (!prevV || !v) return 0;
  return transitionCost(asState(prevV), asState(v));
}

/** Detect low-register mud in a voicing (for tests / warnings). */
export function muddyPairs(v) {
  const all = [v.bass, ...v.upper];
  const out = [];
  for (let i = 0; i + 1 < all.length; i++) if (all[i] < MUD_LIMIT && all[i + 1] - all[i] < 5) out.push([all[i], all[i + 1]]);
  return out;
}

export { QUALITIES };
