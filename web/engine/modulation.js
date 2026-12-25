// Modulations. Flow: choose a target key, then one of several paths into it, each with concrete chords
// and an audition of the seam (end of the old section → bridge → start of the new one).
//
//   direct     — the new section simply starts in the new key.
//   dominant   — V7 of the new key.
//   iiV        — ii7–V7 of the new key (iiø7–V7 in minor).
//   pivot      — a chord diatonic in both keys, then V7 of the new key; unavailable if none exists.
//   commonTone — a chord of the new key that keeps the top note of the old ending.
//   mixture    — a chord borrowed from the parallel mode of the old key that belongs to the new key, then V7.
//   mediant    — only for keys a third apart: a major chord a third from the old tonic that is IV or V
//                of the new key (C → A → E, C → E♭ → A♭), or the jump itself.
//
// Bridge chords replace the tail of the old section, so its length is kept. If the old section repeats,
// its last pass is split off as a copy and only that copy gets the bridge; removing the bridge merges
// the copy back.

import { pc, mod, transpose, sameNote, noteName } from './pitch.js';
import { makeChord, chordSymbol, cloneChord, chordsEqual, chordTones } from './chords.js';
import { familyOf, scalePcs, makeKey, keyOn, keysEqual, diatonicChord, dominantChord, inKey, analyze, keyName, tonicChord, allKeys, signature } from './keys.js';
import { voiceSequence } from './voicing.js';
import { MAX_REPEATS, carryArrangement, cloneSong, setSectionKey, voiceSong, timeline } from './song.js';

export function keyLift(a, b) {
  const A = new Set(scalePcs(a));
  return scalePcs(b).filter(p => !A.has(p)).length;
}

export function keyRelation(a, b) {
  if (keysEqual(a, b)) return 'same';
  const d = mod(pc(b.tonic) - pc(a.tonic), 12);
  if (d === 0) return 'parallel';
  if (keyLift(a, b) === 0) return 'relative';
  if (a.mode === b.mode && d === 7) return 'dominant';
  if (a.mode === b.mode && d === 5) return 'subdominant';
  if (a.mode === b.mode && d === 2) return 'stepUp';
  if (a.mode === b.mode && d === 1) return 'halfStepUp';
  if ([3, 4, 8, 9].includes(d)) return 'mediant';
  return 'distant';
}

/** All 24 target keys, closest first. Spelling follows the side of the circle of the old key. */
export function targetKeys(from) {
  return allKeys().filter(k => !keysEqual(k, from)).map(k => ({ key: k, lift: keyLift(from, k), relation: keyRelation(from, k) }))
    .sort((x, y) => x.lift - y.lift || mod(pc(x.key.tonic) * 7 - pc(from.tonic) * 7, 12) - mod(pc(y.key.tonic) * 7 - pc(from.tonic) * 7, 12));
}

const PREDOMINANT = { major: ['ii', 'IV', 'vi'], minor: ['iv', 'ii°', 'VI'] };

function v7(key, beats) { return dominantChord(key, { seventh: true, beats }); }
function ii7(key, beats) {
  return makeChord(transpose(key.tonic, 1, 2), familyOf(key) === 'minor' ? 'm7b5' : 'm7', { beats });
}

/** Triads diatonic to both keys (natural collections; minor also allows V and vii° with the raised 7th). */
export function pivotChords(a, b) {
  const out = [];
  for (let d = 0; d < 7; d++) {
    const c = diatonicChord(a, d);
    if (inKey(c, b)) out.push(c);
  }
  return out;
}

function borrowedFromParallel(a) {
  const par = makeKey(a.tonic, familyOf(a) === 'major' ? 'minor' : 'major');
  const out = [];
  for (let d = 0; d < 7; d++) {
    const c = diatonicChord(par, d);
    if (!inKey(c, a)) out.push(c);
  }
  return out;
}

function mediantRoots(tonic) {
  return [transpose(tonic, 2, 3), transpose(tonic, 2, 4), transpose(tonic, 5, 8), transpose(tonic, 5, 9)];
}

/** Key a spelled the way it is closest to key b: from F♯ to D♭ it is G♭, and the chords they share show. */
function spelledNear(a, b) {
  const far = k => Math.abs(signature(k) - signature(b));
  return [a, makeKey(transpose(a.tonic, 1, 0), a.mode), makeKey(transpose(a.tonic, 6, 0), a.mode)].reduce((x, y) => far(y) < far(x) ? y : x);
}

/**
 * Paths from key a to key b.
 * ctx = { from, to, lastChord (effective, old key), lastVoicing, beats }.
 * Returns [{ id, available, bridge: [chords], score, reason: { key, params } }].
 */
export function modulationPaths(ctx) {
  const { to: b, beats = 4 } = ctx, a = spelledNear(ctx.from, b);
  const B = (c) => { const x = cloneChord(c); x.beats = beats; return x; };
  const paths = [];
  const toName = keyName(b);
  const relation = keyRelation(a, b);
  // direct
  paths.push({ id: 'direct', available: true, bridge: [], reason: { key: relation === 'stepUp' ? 'mod.why.truckDriver' : 'mod.why.direct', params: { to: toName } } });
  // dominant
  paths.push({ id: 'dominant', available: true, bridge: [v7(b, beats)], reason: { key: 'mod.why.dominant', params: { v: chordSymbol(v7(b, beats)), to: toName } } });
  // ii–V
  paths.push({ id: 'iiV', available: true, bridge: [ii7(b, beats), v7(b, beats)], reason: { key: 'mod.why.iiV', params: { ii: chordSymbol(ii7(b, beats)), v: chordSymbol(v7(b, beats)), to: toName } } });
  // pivot
  const bV = transpose(b.tonic, 4, 7);
  const piv = pivotChords(a, b).filter(c => !sameNote(c.root, b.tonic) && !sameNote(c.root, bV));
  if (piv.length) {
    piv.sort((x, y) => rankPivot(y, b) - rankPivot(x, b));
    const p = B(piv[0]);
    const an = analyze(p, a), bn = analyze(p, b);
    paths.push({ id: 'pivot', available: true, bridge: [p, v7(b, beats)], pivot: chordSymbol(p),
      reason: { key: 'mod.why.pivot', params: { chord: chordSymbol(p), inA: an.label, inB: bn.label, from: keyName(ctx.from), to: toName } } });
  } else paths.push({ id: 'pivot', available: false, bridge: [], reason: { key: 'mod.none.pivot', params: { to: toName } } });
  // common tone
  const ct = commonTonePath(ctx, beats);
  paths.push(ct);
  // mixture
  const mix = borrowedFromParallel(a).filter(c => inKey(c, b) && !sameNote(c.root, b.tonic) && !sameNote(c.root, bV) && c.q !== 'dim');
  if (mix.length) {
    mix.sort((x, y) => rankPivot(y, b) - rankPivot(x, b));
    const m = B(mix[0]);
    paths.push({ id: 'mixture', available: true, bridge: [m, v7(b, beats)],
      reason: { key: 'mod.why.mixture', params: { chord: chordSymbol(m), par: keyName(keyOn(pc(a.tonic), familyOf(a) === 'major' ? 'minor' : 'major')), inB: analyze(m, b).label, to: toName } } });
  } else paths.push({ id: 'mixture', available: false, bridge: [], reason: { key: 'mod.none.mixture', params: { to: toName } } });
  // chromatic mediant
  const d = mod(pc(b.tonic) - pc(a.tonic), 12);
  if ([3, 4, 8, 9].includes(d)) {
    const IV = transpose(b.tonic, 3, 5), V = transpose(b.tonic, 4, 7);
    const roots = mediantRoots(a.tonic);
    const m = roots.find(r => sameNote(r, V)) || roots.find(r => sameNote(r, IV));
    const bridge = m ? [makeChord(m, 'maj', { beats })] : [];
    paths.push({ id: 'mediant', available: true, bridge,
      reason: { key: m ? 'mod.why.mediantVia' : 'mod.why.mediantJump', params: { chord: m ? chordSymbol(bridge[0]) : toName, from: keyName(ctx.from), to: toName } } });
  } else paths.push({ id: 'mediant', available: false, bridge: [], reason: { key: 'mod.none.mediant', params: { to: toName } } });

  // Score: preparation and smoothness of the seam.
  const base = { pivot: 0.95, iiV: 0.9, mixture: 0.85, dominant: 0.8, commonTone: 0.78, mediant: 0.75, direct: 0.55 };
  const lift = keyLift(a, b);
  for (const p of paths) {
    if (!p.available) { p.score = 0; continue; }
    let s = base[p.id];
    if (p.id === 'direct') s *= relation === 'stepUp' || relation === 'relative' || relation === 'parallel' ? 1.2 : Math.max(0.5, 1 - lift * 0.08);
    if (p.id === 'dominant') s *= Math.max(0.6, 1 - lift * 0.05);
    if (ctx.lastVoicing && p.bridge.length) {
      const seq = [...p.bridge, tonicChord(b)].map(c => ({ chord: c, tex: 1 }));
      const vs = voiceSequence(seq, { prev: ctx.lastVoicing });
      const motion = vs.reduce((acc, v) => acc + v.pairs.reduce((x, [f, t]) => x + Math.abs(t - f), 0), 0);
      s *= Math.exp(-motion / 60);
    }
    p.score = s;
  }
  const order = ['direct', 'pivot', 'commonTone', 'mixture', 'mediant', 'dominant', 'iiV'];
  paths.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));
  return paths;
}

function rankPivot(c, b) {
  const an = analyze(c, b);
  const i = PREDOMINANT[familyOf(b)].indexOf(an.key);
  return i >= 0 ? 10 - i : 0;
}

function commonTonePath(ctx, beats) {
  const { from: a, to: b, lastVoicing } = ctx;
  const toName = keyName(b);
  if (!lastVoicing) return { id: 'commonTone', available: false, bridge: [], reason: { key: 'mod.none.commonTone', params: { to: toName } } };
  const cands = familyOf(b) === 'major'
    ? [v7(b, beats), dominantChord(b, { seventh: false, beats }), diatonicChord(b, 3, { beats }), ii7(b, beats), diatonicChord(b, 5, { beats }), diatonicChord(b, 2, { beats })]
    : [v7(b, beats), diatonicChord(b, 3, { beats }), diatonicChord(b, 5, { beats }), ii7(b, beats), diatonicChord(b, 2, { beats })];
  const top = mod(lastVoicing.upper[lastVoicing.upper.length - 1], 12);
  const contains = (c, p) => chordTones(c).map(pc).includes(p);
  let pick = cands.find(c => contains(c, top));
  let inner = false, held = top;
  if (!pick) {
    for (const m of [...lastVoicing.upper].reverse()) { pick = cands.find(c => contains(c, mod(m, 12))); if (pick) { inner = true; held = mod(m, 12); break; } }
  }
  if (!pick) return { id: 'commonTone', available: false, bridge: [], reason: { key: 'mod.none.commonTone', params: { to: toName } } };
  const tone = spellIn(pick, held);
  return { id: 'commonTone', available: true, bridge: [pick], heldPc: held,
    reason: { key: inner ? 'mod.why.commonToneInner' : 'mod.why.commonTone', params: { chord: chordSymbol(pick), note: tone || '', to: toName } } };
}
function spellIn(c, p) { const t = chordTones(c).find(x => pc(x) === p); return t ? noteName(t) : null; }

// ------------------------------------------------------------------ applying a path to the song
/**
 * If the section before si repeats, split its last pass off as a copy (repeats − 1 stay in the original):
 * the bridge then sounds only once, on the way out. Returns the target's new index.
 */
function splitLastPass(song, si) {
  const prev = song.sections[si - 1];
  if (!prev || prev.repeats <= 1) return si;
  const copy = JSON.parse(JSON.stringify(prev));
  copy.id = prev.id + 'x' + Date.now().toString(36);
  copy.repeats = 1; copy.arrival = null; copy.splitFrom = prev.id;
  copy.chords.forEach(c => { c.id = cloneChord(c).id; });
  prev.repeats -= 1;
  song.sections.splice(si, 0, copy);
  return si + 1;
}

const sameNotes = (a, b) => !!a && !!b && a.bass === b.bass && String(a.up) === String(b.up);
/** Neither chord is arranged by hand, or both are, alike. */
const sameArrangement = (a, b) => !a.voicing?.locked === !b.voicing?.locked && (!a.voicing?.locked || sameNotes(a.voicing, b.voicing));

/**
 * Remove a previous bridge from the section before si and put back what it replaced, where the bridge ended.
 * Only the chords of the bridge go, wherever they were moved to: chords added since then stay. A last pass split off
 * for that bridge merges back into its original when they are the same again. Returns the target's new index.
 */
export function clearBridge(song, si) {
  const prev = song.sections[si - 1];
  if (!prev) return si;
  const list = prev.chords;
  const last = list.map(c => c.role).lastIndexOf('bridge');
  if (last >= 0) {
    const own = part => part.filter(c => c.role !== 'bridge');
    list.splice(0, list.length, ...own(list.slice(0, last)), ...(prev.bridgeReplaced ?? []), ...list.slice(last + 1));
  }
  prev.bridgeReplaced = null;
  const orig = song.sections[si - 2];
  if (prev.splitFrom && orig && orig.id === prev.splitFrom && orig.repeats + prev.repeats <= MAX_REPEATS && orig.chords.length === prev.chords.length
      && orig.chords.every((c, i) => chordsEqual(c, prev.chords[i]) && c.beats === prev.chords[i].beats && sameArrangement(c, prev.chords[i]))) {
    orig.repeats += prev.repeats;
    song.sections.splice(si - 1, 1);
    return si - 1;
  }
  return si;
}

/** Distribute `total` beats over n chords, n ≤ total (whole beats). */
function splitBeats(total, n) {
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - each * (n - 1) : each));
}

/** Puts a path's chords at the end of the section before si. Returns the target's index afterwards. */
function putBridge(song, si, path) {
  if (!song.sections[si - 1]?.chords.length || !path.bridge.length) return si;
  si = splitLastPass(song, si);
  const prev = song.sections[si - 1];
  const list = prev.chords;
  const nb = path.bridge.length;
  let m = 0, sum = 0;
  while (m < list.length && (sum < 2 * nb || m === 0)) { sum += list[list.length - 1 - m].beats; m++; }
  if (m >= list.length && list.length > 1) { m = list.length - 1; sum = list.slice(1).reduce((s, c) => s + c.beats, 0); }
  prev.bridgeReplaced = list.splice(list.length - m, m);
  // Where there are fewer beats than chords, the last ones lead in: the section keeps its length.
  const bridge = path.bridge.slice(-sum), beats = splitBeats(sum, bridge.length);
  bridge.forEach((c, i) => list.push({ ...cloneChord(c), beats: beats[i], role: 'bridge', path: path.id }));
  return si;
}

/** Index of the section a listener enters at si: a last pass split off for a bridge belongs to the one before it. */
export function entryOf(song, si) {
  const s = song.sections[si];
  return s?.splitFrom && song.sections[si - 1]?.id === s.splitFrom ? si - 1 : si;
}
/** Index of the section entered after the one at si, or -1. */
export function nextEntry(song, si) {
  const s = song.sections[entryOf(song, si)];
  let j = entryOf(song, si) + 1;
  if (song.sections[j]?.splitFrom === s.id) j++;
  return j < song.sections.length ? j : -1;
}
/** The chords that lead into section si, [] when it starts without any. */
export function bridgeInto(song, si) { return song.sections[si]?.arrival ? (song.sections[si - 1]?.chords ?? []).filter(c => c.role === 'bridge') : []; }

/** Paths into section si in key `to`, worked out as if there were no bridge there yet. */
export function pathsInto(song, si, to, beats = 4) {
  const base = cloneSong(song), at = clearBridge(base, si);
  return modulationPaths({ from: base.sections[at - 1].key, to, lastVoicing: voiceSong(base)[at - 1].last, beats });
}
/** The path that prepares the new key best, or null when there is nothing to put its chords into. */
export function smoothPath(song, si, to, beats = 4) {
  if (!song.sections[si - 1]?.chords.length) return null;
  return pathsInto(song, si, to, beats).filter(p => p.available && p.bridge.length).sort((a, b) => b.score - a.score)[0] ?? null;
}

/** Gives a section back the key and chords it had before its modulation. Lengths and patterns changed since stay. */
function toOriginal(section) {
  const was = section.arrival?.original;
  if (!was) return;
  const then = { key: was.key, chords: was.chords };
  setSectionKey(then, section.key, { texture: section.texture });
  const untouched = then.chords.length === section.chords.length && then.chords.every((c, i) => chordsEqual(c, section.chords[i]));
  if (untouched) {
    section.chords = section.chords.map((c, i) => {
      const old = was.chords[i], moved = then.chords[i].voicing, back = { ...c, root: old.root, q: old.q, bass: old.bass };
      const carried = carryArrangement(c, back, section.key, was.key, section.texture);
      // An arrangement from before comes back as it was, unless it has been changed or let go since.
      const letGo = moved?.locked && !c.voicing?.locked;
      return old.voicing?.locked && !letGo && (!carried.voicing?.locked || sameNotes(moved, c.voicing)) ? { ...back, voicing: old.voicing } : carried;
    });
    section.key = was.key;
  } else setSectionKey(section, was.key);
}

/**
 * Changes the key of section si with `change`, which returns its index afterwards. A bridge from it into the next
 * section led out of the old key, so it is made again from the new one, or dropped when both keys are now the same.
 */
function rekey(song, si, change) {
  const section = song.sections[si], out = nextEntry(song, si), next = song.sections[out];
  const id = bridgeInto(song, out).length ? next.arrival.path : null;
  if (id) clearBridge(song, out);
  change();
  if (id) {
    const at = song.sections.indexOf(next);
    if (keysEqual(song.sections[at - 1].key, next.key)) next.arrival = null;
    else {
      const path = pathsInto(song, at, next.key).find(p => p.id === id && p.available && p.bridge.length) ?? smoothPath(song, at, next.key);
      if (path) { next.arrival.path = path.id; putBridge(song, at, path); }
    }
  }
  return song.sections.indexOf(section);
}

/**
 * Apply modulation into section si: new key for si, bridge chords at the end of si − 1. Mutates song.
 * Returns the target section's index afterwards (it moves when a repeated section's last pass is split off).
 */
export function applyModulation(song, si, toKey, path) {
  const target = song.sections[si];
  return rekey(song, si, () => {
    const at = clearBridge(song, si), copy = x => JSON.parse(JSON.stringify(x));
    toOriginal(target);
    const from = copy(song.sections[at - 1]?.key ?? target.key);
    const original = { key: copy(target.key), chords: target.chords.map(c => { const { voicing, ...rest } = copy(c); return voicing?.locked ? { ...rest, voicing } : rest; }) };
    setSectionKey(target, toKey);
    target.arrival = { path: path.id, from, original };
    putBridge(song, at, path);
  });
}

/** Puts section si in a key with nothing that leads into it. Returns its index afterwards. */
export function plainKey(song, si, key) {
  const target = song.sections[si];
  return rekey(song, si, () => {
    clearBridge(song, si);
    toOriginal(target);
    setSectionKey(target, key);
    target.arrival = null;
  });
}

/** Takes a modulation back: the key and chords section si had before it. Returns its index afterwards. */
export function removeModulation(song, si) {
  const { arrival } = song.sections[si];
  return arrival ? plainKey(song, si, arrival.original?.key ?? arrival.from) : si;
}

/** What the transition window offers for the key of a section that comes after one in key `from`. */
export function keyMoods(from) {
  const major = familyOf(from) === 'major', at = semis => keyOn(pc(from.tonic) + semis, from.mode);
  return [{ id: 'same', key: from }, { id: 'lift', key: at(2) },
    { id: major ? 'darker' : 'brighter', key: keyOn(pc(from.tonic), major ? 'minor' : 'major') }, { id: 'surprise', key: at(8) }];
}

/** Seam audition: events from 2 chords before the bridge to 2 chords into the new section. */
export function seamPreview(song, si, toKey, path) {
  const s2 = cloneSong(song);
  return seamOf(s2, applyModulation(s2, si, toKey, path));
}

/** The same for a song as it is: how section si is entered. */
export function seamOf(song, si) {
  const startSi = Math.max(0, si - 1);
  const tl = timeline(song, { mode: 'song', sectionIdx: startSi });
  const ev = tl.events;
  const firstNew = ev.findIndex(e => e.si === si);
  if (firstNew < 0) return [];
  let firstBridge = ev.findIndex((e, i) => i < firstNew && e.chord.role === 'bridge' && e.si === si - 1 && i > firstNew - 6);
  if (firstBridge < 0) firstBridge = firstNew;
  return ev.slice(Math.max(0, firstBridge - 2), firstNew + 2).map(e => ({ ...e, isBridge: e.chord.role === 'bridge', isNew: e.si === si }));
}
