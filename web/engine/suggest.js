// Suggestions: concrete voiced chords scored in context.
// A candidate is scored by
//   - voice leading from the previous voicing (and into the next one when replacing in the middle),
//   - Lerdahl TPS distance (how far the step travels) and harmonic attraction (does it resolve
//     what the previous chord asked for, does it lead into the next),
//   - the genre profile (roman-numeral, chord-quality and root-motion multipliers, adventure),
//   - a penalty for repeating the same chord and for rough voicings.
// Every suggestion carries one reason (i18n key + params) and a short tag for the stage.

import { pc, mod, noteName, transpose } from './pitch.js';
import { makeChord, chordsEqual, chordPcs, QUALITIES, chordSymbol, isSus } from './chords.js';
import { scale, diatonicChord, analyze, effectiveChord, isTonic, makeKey, tonicChord, inKey, familyOf, isModal, colourChord, parallelKeys, borrowedFrom, modeName, passingTarget } from './keys.js';
import { tension, attraction, tpsDistance, roughness, isDramatic } from './tension.js';
import { brightness, brightnessToZ } from './brightness.js';
import { voiceBetween, motionCost } from './voicing.js';
import { parseRoman, idiomMatch, idiomChords, isRealIdiom, IDIOM_CAP, MODE_IDIOMS, fnOf, fnStep } from './idioms.js';


/** Candidate pool for a key (written chords, before texture). */
export function candidatePool(key, beats = 4, profile = null) {
  const out = [];
  const add = (root, q, bass = null) => out.push(makeChord(root, q, { beats, bass }));
  const sc = scale(key);
  for (let d = 0; d < 7; d++) out.push(diatonicChord(key, d, { beats }));
  const T = key.tonic;
  const at = (steps, semis) => transpose(T, steps, semis);
  const tri = d => diatonicChord(key, d).q;
  /** Diatonic triad on degree d over the scale note on degree b (inversions and passing basses). */
  const slash = (d, b) => add(sc[d], tri(d), sc[b]);
  /** Into the next note of the key only: a mode may have no whole tone to fill there. */
  const passing = (root, q = 'dim7') => { const ch = makeChord(root, q, { beats }); if (passingTarget(ch, key)) out.push(ch); };
  const dominants = degrees => { for (const d of degrees) if (tri(d) !== 'dim') add(transpose(sc[d], 4, 7), '7'); };
  if (familyOf(key) === 'major') {
    add(at(4, 7), '7');            // V7
    add(T, 'sus2'); add(T, 'sus4'); add(at(3, 5), 'sus2'); add(at(4, 7), 'sus4');
    add(at(3, 5), 'min');          // iv
    add(at(5, 8), 'maj');          // bVI
    add(at(6, 10), 'maj');         // bVII
    add(at(2, 3), 'maj');          // bIII
    add(at(4, 7), 'min');          // v
    add(at(1, 1), 'maj');          // bII
    add(T, 'min');                 // i
    add(at(6, 11), 'dim7');        // vii°7 (from the parallel minor)
    add(at(1, 1), '7');            // ♭II7: tritone substitute for V7 (jazz, bossa, neo-soul)
    // Passing diminished sevenths: the bass climbs a semitone through them (gospel, jazz, musical):
    // ♯i°7 → ii, ♯ii°7 → iii (or I/3), ♯iv°7 → V (or I/5), ♯v°7 → vi; iii° → IV is one finger away from iii.
    for (const d of [0, 1, 3, 4]) passing(transpose(sc[d], 0, 1));
    passing(sc[2], 'dim'); passing(sc[2]);
    // Secondary dominants V/ii V/iii V/IV V/V V/vi.
    dominants([1, 2, 3, 4, 5]);
    // Inversions and passing basses: the walking bass lines of pop and film (C/E, C/G, F/A, G/B, Dm/F,
    // C/B and Am/G on the way down, D/F♯ = V/V⁶, E/G♯ = V/vi⁶).
    slash(0, 2); slash(0, 4); slash(3, 5); slash(4, 6); slash(1, 3); slash(0, 6); slash(5, 4);
    add(sc[1], 'maj', transpose(sc[1], 2, 4));   // D/F♯
    add(sc[2], 'maj', transpose(sc[2], 2, 4));   // E/G♯
  } else {
    add(at(4, 7), 'maj');          // V (harmonic)
    add(at(4, 7), '7');            // V7
    add(at(6, 11), 'dim7');        // vii°7 (harmonic minor)
    add(at(3, 5), 'maj');          // IV (dorian)
    add(at(1, 1), 'maj');          // bII (phrygian)
    add(T, 'maj');                 // I (picardy)
    add(at(5, 8), 'min');          // minor chord on ♭6 (Fm in A minor: iv of the relative major, a film shade)
    add(at(1, 1), '7');            // ♭II7: tritone substitute for V7
    passing(transpose(sc[3], 0, 1)); // ♯iv°7: passing from iv up to V (Dm → D♯°7 → E)
    passing(sc[4], 'dim'); passing(sc[4]); // v° → VI (Em → E° → F)
    add(T, 'sus2'); add(T, 'sus4'); add(at(4, 7), 'sus4'); add(at(5, 8), 'sus2');
    // Secondary dominants V/III V/iv V/V V/VI V/VII (B7 → E7 in A minor is the V of V).
    dominants([2, 3, 5, 6]);
    add(at(1, 2), '7');            // V/V
    // Inversions and passing basses: Am/C, Am/G (descending), C/G (III⁶₄, Am → C/G → F),
    // G/B, Dm/F, E/G♯ (V⁶ → i), D/F♯ (dorian IV⁶), Am/E.
    slash(0, 2); slash(0, 6); slash(2, 6); slash(6, 1); slash(3, 5); slash(0, 4);
    add(at(4, 7), 'maj', at(6, 11));             // E/G♯
    add(at(3, 5), 'maj', transpose(at(3, 5), 2, 4)); // D/F♯
  }
  if (isModal(key)) for (const par of parallelKeys(key)) for (let d = 0; d < 7; d++) out.push(diatonicChord(par, d, { beats }));
  // The genre's own vocabulary. Duplicates of chords already in the pool are skipped when scoring.
  for (const r of profile?.vocab?.[familyOf(key)] || []) {
    const ch = parseRoman(r, key);
    if (ch) out.push(makeChord(ch.root, ch.q, { beats, bass: ch.bass }));
  }
  return out;
}

function motionKind(a, b) {
  const d = mod(pc(b.root) - pc(a.root), 12);
  if (d === 0) return 'static';
  if (d === 5) return 'fifthDown';
  if ([1, 2, 10, 11].includes(d)) return 'stepwise';
  if ([3, 4, 8, 9].includes(d)) return 'thirdRelated';
  return null;
}

const HANGING = ['sus4', '7sus4', '9sus4'];
/**
 * A chord on the same root is a move only when it gains somewhere to go: a suspension resolves (Gsus4 → G),
 * a chord becomes the dominant or the leading diminished of another (C → C7, Em → E°), the minor v gains its
 * leading tone, IV darkens to iv. Anything else (C → Csus4, C/E, Cadd9) is a shade of the same chord.
 */
export function turnsOnRoot(prev, cand, key, an = analyze(cand, key)) {
  if (pc(prev.root) !== pc(cand.root) || cand.bass || isSus(cand.q)) return false;
  if (HANGING.includes(prev.q)) return an.kind === 'diatonic';
  const before = analyze(prev, key);
  if (an.kind === 'secondary') return before.key !== an.key;
  if (passingTarget(cand, key)) return !passingTarget(prev, key);
  return (before.key === 'IV' && an.key === 'iv') || (before.key === 'v' && an.key === 'V' && an.diatonic);
}

/**
 * The clearest chromatic line that ends on a note of `voicing`: a voice that has moved by semitones in one
 * direction through the voicings before it (F♯–E♯–E). Two semitones in a row never happen inside a scale,
 * so three notes already stand out. Returns { notes, held } or null; held = nothing else moves in the last step,
 * and such a line comes before a longer one among other moving voices.
 */
export function chromaticLine(voicing, before = []) {
  let best = null;
  const last = before[before.length - 1];
  if (!last) return null;
  for (const note of voicing.upper) for (const step of [-1, 1]) {
    const notes = [note];
    for (let i = before.length - 1; i >= 0 && before[i].upper.includes(notes[0] - step); i--) notes.unshift(notes[0] - step);
    if (notes.length < 3) continue;
    const held = voicing.notes.every(n => n === note || last.notes.includes(n));
    if (!best || held > best.held || (held === best.held && notes.length > best.notes.length)) best = { notes, held };
  }
  return best;
}
/** Tritone substitute ♭II7: a dominant seventh a semitone above the tonic, sliding down into it. */
export function isTritoneSub(ch, key) {
  return !ch.bass && ['7', '9', '7s11', '13'].includes(ch.q) && mod(pc(ch.root) - pc(key.tonic), 12) === 1;
}

/**
 * Genre weight of a scale degree. A genre's degree table is written for its home mode (profile.mode,
 * major by default). In the other mode the chord is read in the relative key of that mode, so in
 * A minor Pop weights Am as vi, F as IV, C as I and G as V: the same four-chord loop.
 */
export function degreeWeight(cand, key, profile, an = analyze(cand, key)) {
  const deg = profile.degree || {};
  const home = profile.mode === 'minor' ? 'minor' : 'major';
  if (familyOf(key) === home) return deg[an.key] ?? 1;
  if (an.kind === 'diatonic') {
    // The leading-tone chords of harmonic minor keep their function: the dominant and vii°.
    if (familyOf(key) === 'minor' && (an.key === 'V' || an.key === 'vii°')) return deg[an.key] ?? 1;
    const rel = familyOf(key) === 'minor'
      ? makeKey(transpose(key.tonic, 2, 3), 'major')
      : makeKey(transpose(key.tonic, 5, 9), 'minor');
    return deg[analyze(cand, rel).key] ?? 1;
  }
  // Borrowed I, IV, II in minor share their numerals with major's diatonic chords: no genre weight.
  if (familyOf(key) === 'minor' && ['I', 'IV', 'II'].includes(an.key)) return 1;
  return deg[an.key] ?? 1;
}

/**
 * The numeral goes with the name on screen, so it counts the notes the texture adds: E7 is V7, though E was
 * written and weighed. A secondary dominant whose added ninth hides what it leads to keeps its own: V⁶/V.
 */
function shownNumeral(an, eff, key) {
  const full = analyze(eff, key);
  return an.kind === 'secondary' && full.kind !== 'secondary' ? an.label : full.label;
}

const COLOUR_WEIGHT = 1.3;
function genrePrior(cand, eff, key, profile, prev, turn) {
  const an = analyze(cand, key);
  let p = degreeWeight(cand, key, profile, an);
  // The genre's tables know only major and minor, so they say too little about the chord that makes the mode.
  const colour = colourChord(key);
  if (colour && pc(colour.root) === pc(cand.root) && an.diatonic) p = Math.max(1, p) * COLOUR_WEIGHT;
  // Weigh the written chord, not the textured one: texture is the section's colour, not a choice
  // between candidates. A plain triad is neutral (1); a chord written with its own colour (V7, °7, sus,
  // add9) is weighted relative to what the section's texture already gives every triad.
  const fam = QUALITIES[cand.q].family, qw = profile.quality || {};
  const texFam = ['triad', 'seventh', 'ninth'][Math.min(2, eff.texLevel ?? 0)];
  if (fam !== 'triad') p *= Math.max(0.5, Math.min(1.6, (qw[fam] ?? 1) / Math.max(qw.triad ?? 1, qw[texFam] ?? 1)));
  if (cand.bass) p *= profile.inversion ?? 1;
  if (passingTarget(cand, key)) p *= profile.passing ?? 0.3;
  if (isTritoneSub(cand, key)) p *= profile.tritoneSub ?? 0.25;
  if (prev && !turn) { const mk = motionKind(prev, cand); if (mk) p *= profile.motion?.[mk] ?? 1; }
  const adv = profile.adventure ?? 0.3;
  // A few chords from outside are enough to lose a mode: the ear goes back to plain major or minor.
  if (isModal(key) && !an.diatonic) p *= 0.6;
  if (an.kind === 'borrowed') p *= 0.35 + adv * 0.9;
  else if (an.kind === 'secondary') p *= 0.3 + adv * 0.9;
  else if (an.kind === 'chromatic') p *= 0.15 + adv * 0.6;
  return { prior: p, an };
}

/**
 * Place in the phrase. Phrases run in 4-bar groups, so the same chord means different things on bar 1,
 * mid-phrase and on the last bar of a group. position = { start, beats, total? } in beats within the
 * section; total is the section length when it is fixed (replace / insert in the middle), absent when
 * appending. Returns a mild multiplier and the role, which also picks the reason text.
 */
export const PHRASE_BEATS = 16;
const PREDOMINANT_KEYS = ['ii', 'IV', 'iv', 'ii°', 'VI', 'bVI'];
export function phraseFactor(position, { t, tonic, an, nextE }) {
  if (!position || position.start == null) return { k: 1, role: null };
  const { start, beats = 4, total = null } = position;
  const end = start + beats;
  if (start === 0) return { k: 0.55 + 0.65 * (1 - t), role: 'sectionStart' };
  if (start % PHRASE_BEATS === 0) return { k: 0.75 + 0.45 * (1 - t), role: 'phraseStart' };
  if (total != null && end >= total) {
    // Last chord of the section: what follows decides (attraction is scored already); at the very end
    // of the song the tonic closes.
    return nextE ? { k: 1, role: 'sectionEnd' } : { k: tonic ? 1.3 : 0.9, role: 'songEnd' };
  }
  if (end % PHRASE_BEATS === 0) {
    // Bar 4 of 8: a half cadence (stop on tension) is the classic answer; bar 8: rest or tension both work.
    if (end % (2 * PHRASE_BEATS) !== 0) return { k: tonic ? 0.85 : 0.85 + 0.45 * t, role: 'halfCadence' };
    return { k: 0.9 + 0.35 * Math.max(t, tonic ? 1 : 0), role: 'cadence' };
  }
  if ((end + beats) % PHRASE_BEATS === 0 && PREDOMINANT_KEYS.includes(an.key)) return { k: 1.15, role: 'preCadence' };
  return { k: tonic ? 0.88 : 1, role: 'mid' };
}

/**
 * Score candidates in context.
 * ctx = { key, profile, sectionTex, prev, prevVoicing, next, nextVoicing, nextKey, prev2, position, voicings }
 * prev / next / prev2 are written chords (or null); prev2 is the chord before prev (ping-pong check);
 * slot voices a candidate as the song will once it is there (see slotIn), without it it is led between the neighbours;
 * voicings are the last few up to prev (for a chromatic line);
 * position places the candidate in the section (see phraseFactor). Returns sorted [{ chord, eff, voicing, score, reason, tag, ... }].
 */
export function scoreCandidates(ctx, pool = candidatePool(ctx.key, ctx.profile?.beatsPerChord ?? 4, ctx.profile)) {
  const { key, profile = {}, sectionTex = 1 } = ctx;
  // Genre logic: weights of the scorer's parts, the pull of dominants, cadences and function steps.
  const cw = { vl: 1, dist: 1, res: 1, out: 1, ...(profile.core || {}) };
  const domPull = profile.dominantPull ?? 1;
  const idioms = [...(MODE_IDIOMS[key.mode] ?? []), ...(profile.idioms ?? [])];
  const history = historyOf(ctx);
  const prevFn = ctx.prev ? fnOf(ctx.prev, key) : null;
  const nextFn = ctx.next ? fnOf(ctx.next, ctx.nextKey || key) : null;
  const prevE = ctx.prev ? effectiveChord(ctx.prev, key, sectionTex) : null;
  const nextE = ctx.next ? effectiveChord(ctx.next, ctx.nextKey || key, sectionTex) : null;
  const tPrev = prevE ? tension(prevE, key) : 0;
  const reg = { center: profile.register?.center ?? 64, bassCenter: profile.register?.bassCenter ?? 43 };
  const res = [];
  const seen = new Set();
  const prevAn0 = ctx.prev ? analyze(ctx.prev, key) : null;
  const prevPass = ctx.prev ? passingTarget(ctx.prev, key) : null;
  const home = familyOf(key) === 'minor' ? 'i' : 'I';
  const dominantGoal = !prevAn0 ? null
    : prevAn0.kind === 'secondary' ? prevAn0.key.split('/')[1]
    : (prevAn0.kind === 'diatonic' || isModal(key)) && (prevAn0.key === 'V' || prevAn0.key === 'vii°') && !isSus(ctx.prev.q) ? home
    : isTritoneSub(ctx.prev, key) ? home
    : prevPass ? analyze(prevPass, key).key
    : null;
  // A chord that names its goal, or hangs on a fourth, asks for an answer however close to home it lies.
  const hanging = !!ctx.prev && HANGING.includes(ctx.prev.q);
  const asks = !!prevPass || hanging || tPrev >= 0.45;
  const prevPcs = prevE ? chordPcs({ ...prevE, bass: null }).sort().join() : null;
  for (const cand of pool) {
    const e = effectiveChord(cand, key, sectionTex);
    const sym = chordSymbol(e);
    if (seen.has(sym)) continue;
    seen.add(sym);
    const v = ctx.slot ? ctx.slot(e, e.texLevel) : voiceBetween(e, e.texLevel, ctx.prevVoicing, ctx.nextVoicing, reg);
    const t = tension(e, key);
    const turn = !!ctx.prev && turnsOnRoot(ctx.prev, cand, key);
    const { prior, an } = genrePrior(cand, e, key, profile, ctx.prev, turn);
    const answers = !cand.bass && (hanging ? turn : !!prevPass && an.key === dominantGoal);
    let s = 0;
    // 1. Voice leading in and out.
    const vlIn = ctx.prevVoicing ? motionCost(ctx.prevVoicing, v) : 0;
    const vlOut = ctx.nextVoicing ? motionCost(v, ctx.nextVoicing) : 0;
    const sVl = Math.exp(-(vlIn + vlOut) / (ctx.nextVoicing && ctx.prevVoicing ? 12 : 7));
    // 2. Harmonic distance and attraction from prev.
    let sDist = 0.6, sRes = 0, sOut = 0.5, att = 0, attOut = 0, dIn = null;
    if (prevE) {
      dIn = tpsDistance(prevE, cand, key).delta;
      sDist = dIn === 0 ? 0.05 : Math.exp(-Math.max(0, dIn - 4) / 7);
      att = attraction(prevE, cand, key); // resolution is judged on the chord's core, not its colour tones
      sRes = asks ? Math.min(1, att / 2.2) * (t < 0.3 || answers ? 1 : 0.5) : Math.min(1, att / 3) * 0.6;
    } else {
      sDist = isTonic(e, key) ? 1 : Math.exp(-tension(e, key) * 2);
    }
    if (nextE) {
      const dOut = tpsDistance(cand, nextE, key).delta;
      attOut = attraction(e, ctx.next, ctx.nextKey || key);
      sOut = 0.5 * (dOut === 0 ? 0.1 : Math.exp(-Math.max(0, dOut - 4) / 7)) + 0.5 * Math.min(1, attOut / 2);
    }
    s = (0.34 * cw.vl * sVl + 0.26 * cw.dist * sDist + 0.22 * cw.res * sRes + (nextE ? 0.28 : 0.1) * cw.out * sOut)
      / (0.34 * cw.vl + 0.26 * cw.dist + 0.22 * cw.res + (nextE ? 0.28 : 0.1) * cw.out) * (0.34 + 0.26 + 0.22 + (nextE ? 0.28 : 0.1));
    s *= prior;
    // After a strongly unstable chord the ear expects an answer (Lerdahl attraction): as much as the genre
    // cares about resolution (techno hardly).
    if (asks) { const g = Math.min(1, cw.res); s *= (1 - 0.45 * g) + 0.9 * g * sRes; }
    // Function steps of the genre: ii → V is not V → ii.
    const fc = fnOf(cand, key, an);
    if (prevFn) s *= fnStep(prevFn, fc, profile);
    if (nextFn) s *= fnStep(fc, nextFn, profile);
    // Dominants as much as the genre expects them (techno 0.1: a V7 → i is not its home move).
    if (fc === 'D') s *= domPull < 1 ? 0.4 + 0.6 * domPull : 1 + 0.15 * (domPull - 1);
    // Diminished chords are dominant colour too: hypnotic genres hardly use them (no B° in deep house).
    if (QUALITIES[cand.q].family === 'dim' && domPull < 1) s *= 0.3 + 0.7 * domPull;
    // Idiom bank: continuing the genre's typical progression, with a capped bonus.
    const idm = idioms.length ? idiomMatch(cand, history, ctx.next, key, idioms) : null;
    if (idm) s *= 1 + IDIOM_CAP * idm.value;
    // A dominant names its goal: V (and vii°) the tonic, V/x the chord x. Attraction alone hardly
    // separates E7 → Am7 from E7 → Cmaj7, because it counts steps, not function.
    if ((dominantGoal && an.key === dominantGoal && !cand.bass) || (answers && hanging)) s *= 1 + 0.3 * Math.min(1.5, domPull);
    // Sus chords are colour variants of a function, not moves of their own.
    // One that a chromatic line runs into while its fourth is held over (F → Fm → Gsus4) is closer to a move.
    const fourth = mod(pc(cand.root) + 5, 12), line = chromaticLine(v, ctx.voicings);
    if (isSus(cand.q)) s *= line && HANGING.includes(cand.q) && ctx.prevVoicing?.upper.some(n => mod(n, 12) === fourth && v.upper.includes(n)) ? 0.75 : 0.6;
    // The same notes under another name (Gsus4 and Csus2) are the same chord too.
    const same = !!prevE && !cand.bass && chordPcs(e).sort().join() === prevPcs;
    if (prevE && (same || chordsEqual(prevE, e))) s *= 0.12 * (profile.motion?.static ?? 1);
    // Same chord over another bass (C → C/E): a walk of the bass, not a change of harmony.
    else if (prevE && sameHarmony(prevE, e)) s *= 0.35;
    if (nextE && chordsEqual(nextE, e)) s *= 0.3;
    // The same before the next chord (Am7/G → Am7): the harmony does not move there either.
    // A sus before its own resolution (Gsus4 → G) is a real move and stays.
    else if (nextE && pc(nextE.root) === pc(e.root) && !isSus(cand.q)) s *= 0.4;
    // No ping-pong A → B → A: going straight back to the chord before the previous one sounds stuck,
    // except in genres built on two-chord vamps (static motion weighted up).
    // Not when the return resolves a dominant (C → G → C is a cadence, not ping-pong); another quality,
    // a sus or another inversion on the same root counts as the same chord (F → C → Fsus2 is still ping-pong).
    if (ctx.prev2 && sameRoot(ctx.prev2, cand) && !(dominantGoal && an.key === dominantGoal)) s *= Math.min(0.9, 0.55 * (profile.motion?.static ?? 1));
    // Inversions and passing basses earn their place by the bass line: a step (1–2 semitones) in from
    // the previous bass and, when known, on to the next one (Am → C/G → F). Without such a line a
    // root-position chord is the plainer choice.
    const bassStep = (a, b) => a != null && b != null && Math.abs(a - b) >= 1 && Math.abs(a - b) <= 2;
    const stepIn = bassStep(ctx.prevVoicing?.bass, v.bass), stepOut = bassStep(v.bass, ctx.nextVoicing?.bass);
    if (cand.bass) s *= (stepIn ? 1.05 : 0.5) * (ctx.nextVoicing ? (stepOut ? 1.15 : 0.6) : 0.85);
    // A passing diminished chord only makes sense between its neighbours: a semitone up into its target
    // (C → C♯°7 → Dm). The tritone substitute slides a semitone down into the tonic.
    const pass = passingTarget(cand, key);
    if (pass) {
      const semi = (a, b) => a != null && b != null && b - a === 1;
      s *= (stepIn ? 1.05 : 0.55) * (ctx.next ? (pc(ctx.next.root) === pc(pass.root) || semi(v.bass, ctx.nextVoicing?.bass) ? 1.3 : 0.4) : 0.85);
    }
    if (isTritoneSub(cand, key) && ctx.next) s *= isTonic(nextE, ctx.nextKey || key) ? 1.25 : 0.6;
    // A secondary dominant gains before its target and loses before anything else.
    if (an.kind === 'secondary' && nextE) {
      const tgt = an.key.split('/')[1], nAn = analyze(nextE, ctx.nextKey || key);
      s *= nAn.key === tgt || nAn.key.split('/')[0] === tgt ? 1.15 : 0.6;
    }
    // Place in the phrase (4-bar groups): see phraseFactor.
    const pf = phraseFactor(ctx.position, { t, tonic: isTonic(e, key), an, nextE });
    s *= 1 + (pf.k - 1) * (profile.cadence ?? 1);
    if (line) s *= 1 + LINE_BONUS * Math.min(2, line.notes.length - 2) * Math.min(1, cw.res);
    const rough = roughness(v.notes) / v.notes.length;
    if (rough > 0.9) s *= 0.85;
    const b = brightness(e, key);
    res.push({ chord: cand, eff: e, voicing: v, raw: s, tension: t, brightness: b, z: brightnessToZ(b, key),
      dramatic: isDramatic(e, key, e.q, t), analysis: { ...an, label: shownNumeral(an, e, key) }, att, attOut, dIn, vlIn, stepIn, stepOut, phrase: pf.role,
      passing: pass, tritoneSub: isTritoneSub(cand, key), idiom: isRealIdiom(idm) ? idm : null,
      turn, same, line, arrives: !!dominantGoal && dominantGoal !== home && an.key === dominantGoal && !cand.bass,
      // A cautious genre follows the line, but not into a dominant seventh of another chord (C–Cmaj7–C7).
      oneFinger: !!line?.held && cw.res >= 0.5 && (an.kind !== 'secondary' || (profile.adventure ?? 0.3) >= 0.25) });
  }
  // The best real idiom continuation is lifted to just below the top, never above a chord that wins
  // on its own score.
  const top = Math.max(...res.map(r => r.raw), 1e-9);
  const lifted = res.filter(r => r.idiom).sort((a, b) => b.idiom.value - a.idiom.value || b.raw - a.raw)[0];
  if (lifted) {
    lifted.raw = Math.max(lifted.raw, top * (0.8 + 0.15 * lifted.idiom.value));
    lifted.genreMove = true;
  }
  // One finger along a chromatic line, to a chord that gains a goal: worth hearing however far from the key.
  for (const r of res) if (r.turn && r.oneFinger) r.raw = Math.max(r.raw, top * 0.5);
  const max = Math.max(...res.map(r => r.raw), 1e-9);
  res.forEach(r => { r.score = r.raw / max; });
  res.sort((a, b) => b.score - a.score);
  res.forEach(r => Object.assign(r, explain(r, ctx, prevE, nextE, tPrev)));
  return res;
}

const LINE_BONUS = 0.25;
/** The last chords up to prev, oldest first. */
const historyOf = ctx => (ctx.history?.length ? ctx.history : [ctx.prev2, ctx.prev].filter(Boolean));
const sameHarmony = (a, b) => pc(a.root) === pc(b.root) && a.q === b.q;
/** Same place for the ping-pong check: the same root, in any quality (F → C → Fm, F → C → Fsus2), over any bass. */
const sameRoot = (a, b) => pc(a.root) === pc(b.root);

/** One suggestion per chord root: sus chords and inversions are variants of it, not separate moves. */
const rootGroup = r => pc(r.eff.root);

/**
 * Directions of a suggestion relative to the chord before it (or to home, at the start):
 * toward light / shadow on the floor, up in tension (or a moving bass line), out of the key.
 */
function directions(r, zPrev, tPrev) {
  return {
    light: r.z - zPrev >= 0.06,
    shadow: zPrev - r.z >= 0.06,
    lift: r.tension - tPrev >= 0.15 || !!r.passing || (!!r.chord.bass && (r.stepIn || r.stepOut)),
    bold: r.analysis.kind !== 'diatonic',
  };
}
// Quality over count: a direction is shown only when its best chord scores at least SLOT_FLOOR of the
// top one; chords out of the key need BOLD_FLOOR (bold slot) or OUT_FLOOR (elsewhere); fillers need
// FILL_FLOOR, and the list may stop at 3.
const SLOT_FLOOR = 0.3, BOLD_FLOOR = 0.45, OUT_FLOOR = 0.6, FILL_FLOOR = 0.35, MIN_COUNT = 3;

/**
 * Pick up to `count` suggestions that point different ways: the most natural continuation first, then
 * the best move toward light, toward shadow, up in tension or along the bass, and a bolder turn out of
 * the key when the genre allows it. The rest is filled by score, and when no chord from outside the key
 * is among them, one comes as an extra at the end (see twistOut).
 */
function pickVaried(all, ctx, count) {
  const key = ctx.key;
  const prevE = ctx.prev ? effectiveChord(ctx.prev, key, ctx.sectionTex ?? 1) : null;
  const zPrev = prevE ? brightnessToZ(brightness(prevE, key), key) : brightnessToZ(brightness(tonicChord(key), key), key);
  const tPrev = prevE ? tension(prevE, key) : 0;
  const adv = ctx.profile?.adventure ?? 0.3;
  // Out of the key it has to be the genre's own move, one finger along a chromatic line, or a bold but fitting turn.
  const turns = r => r.turn && (r.analysis.kind === 'diatonic' ? r.score >= SLOT_FLOOR
    : !!r.idiom || r.oneFinger || (adv >= 0.25 && r.score >= BOLD_FLOOR));
  // Each root is represented by its best variant only: a slot must not take Gsus4 and so shut out G,
  // the second best chord overall.
  const reps = [], seenRoot = new Set();
  // The previous chord's own root is not a move either (C → Csus4, E7 → E7sus4, C → C/E): those
  // colour variants stay in the palette. A genre's own step there is a move (F → Fm → C).
  const eligible = all.filter(r => !r.same && !(ctx.prev && pc(r.eff.root) === pc(ctx.prev.root) && !r.genreMove && !turns(r))
    // Nor the next chord's root, except a sus that resolves into it (C7 or Am7/G before Cmaj7 / Am7 do not move).
    && !(ctx.next && pc(r.eff.root) === pc(ctx.next.root) && !isSus(r.eff.q)));
  for (const r of eligible) {
    if (seenRoot.has(rootGroup(r))) continue;
    // The genre's own move stands for its root (C/G of F–F♯°7–C/G, not C7).
    seenRoot.add(rootGroup(r)); reps.push(eligible.find(x => x.genreMove && rootGroup(x) === rootGroup(r)) ?? r);
  }
  all = reps;
  const picked = [], groups = new Set();
  // One place at most for a chord that turns on the root it stands on.
  const turn = all.find(r => r.turn && turns(r));
  const room = () => count - (turn && !picked.includes(turn) ? 1 : 0);
  let sus = 0, inv = 0;
  const ok = r => !groups.has(rootGroup(r)) && !(isSus(r.eff.q) && sus >= 1) && !(r.chord.bass && inv >= 1);
  // The stage tag names the direction a slot was picked for (the panel keeps the full reason).
  const SLOT_TAG = { light: 'tag.light', shadow: 'tag.shadow', lift: null };
  const take = (r, slot) => {
    groups.add(rootGroup(r)); if (isSus(r.eff.q)) sus++; if (r.chord.bass) inv++;
    r.slot = slot;
    // A genre move keeps its own tag: that it continues the style says more than its direction.
    if (r.idiom) {}
    else if (SLOT_TAG[slot]) r.tag = SLOT_TAG[slot];
    else if (slot === 'lift') r.tag = r.passing || r.chord.bass ? 'tag.bass' : 'tag.tension';
    picked.push(r);
  };
  const first = all.find(ok);
  if (first) take(first, 'natural');
  // The genre's classic move comes right after the natural one.
  const genreMove = all.find(r => r.idiom && ok(r) && r.score >= SLOT_FLOOR);
  if (genreMove && picked.length < room()) take(genreMove, 'idiom');
  // In a mode, then the chord that makes it.
  const colour = colourChord(key), own = colour && eligible.find(r => pc(r.chord.root) === pc(colour.root) && r.analysis.diatonic && ok(r));
  if (own && picked.length < room()) take(own, 'colour');
  for (const slot of ['light', 'shadow', 'lift', 'bold']) {
    if (picked.length >= room()) break;
    if (slot === 'bold' && adv < 0.25) continue;
    // Outside the key only in the "bold" slot, unless the chord fits well on its own.
    const r = all.find(r => r.score >= (slot === 'bold' ? BOLD_FLOOR : SLOT_FLOOR) && ok(r) && directions(r, zPrev, tPrev)[slot]
      && (slot === 'bold' || r.analysis.kind === 'diatonic' || r.score >= OUT_FLOOR));
    if (r) take(r, slot);
  }
  // Fill by score; outside the key only when the genre is adventurous or the chord fits well anyway.
  const inKeyOrStrong = r => r.analysis.kind === 'diatonic' || r.score >= OUT_FLOOR;
  // Fillers: the best acceptable variant of a root not used yet (E/G♯ out of the key must not hide Em7).
  for (const r of eligible) {
    if (picked.length >= room()) break;
    if (ok(r) && r.score >= FILL_FLOOR && inKeyOrStrong(r)) take(r, 'more');
  }
  if (turn && ok(turn)) take(turn, 'turn');
  // At least MIN_COUNT, from the best of the rest.
  for (const r of eligible) {
    if (picked.length >= Math.min(count, MIN_COUNT)) break;
    if (ok(r) && r.score >= 0.1 && inKeyOrStrong(r)) take(r, 'more');
  }
  const odd = count > MIN_COUNT && !picked.some(isOutside) && twistOut(eligible, ctx, picked, prevE);
  if (odd) {
    odd.slot = 'twist';
    odd.tag = 'tag.twist';
    picked.push(odd);
  }
  return picked;
}

/** prevE = prev as it sounds in its texture (G is G7 when warm). A dominant seventh, the major V of a minor key, a dominant of another chord, a diminished chord or a hanging fourth. */
function asksForAnswer(prev, prevE, key) {
  const an = analyze(prev, key);
  return HANGING.includes(prev.q) || an.kind === 'secondary' || QUALITIES[prev.q].family === 'dim' || isTritoneSub(prev, key)
    || (an.key === 'V' && (familyOf(key) === 'minor' || QUALITIES[prevE.q].tones.some(t => t.deg === 'b7')));
}
/** A move out of the key: a borrowed chord or a secondary dominant, not a shade of the chord before (F → Fm). */
const isOutside = r => !r.turn && ['borrowed', 'secondary'].includes(r.analysis.kind);
const ODD_FLOOR = 0.12;
/**
 * The best chord from outside the key, measured against others of its kind: genre weights keep such chords far below
 * those of the key, so against the top of the list hardly any would ever show. None in hypnotic genres, which stay
 * where they are, nor after a chord that asks for its resolution. May share its root with a chord of the list (F, Fm).
 */
function twistOut(eligible, ctx, picked, prevE) {
  const { motion, dominantPull = 1 } = ctx.profile ?? {};
  if (((motion?.static ?? 1) >= 1.6 && dominantPull <= 0.4) || !ctx.prev || asksForAnswer(ctx.prev, prevE, ctx.key)) return null;
  // ♭II of a major key is the farthest of them: only when it is clearly the best.
  const worth = r => r.score * (r.analysis.key === 'bII' && familyOf(ctx.key) === 'major' ? 0.6 : 1);
  // C7 beside C, both going on with the same progression, is the same way on.
  const repeats = r => r.idiom && picked.some(p => p.idiom && rootGroup(p) === rootGroup(r));
  return eligible.filter(r => isOutside(r) && !repeats(r) && !r.chord.bass && !isSus(r.eff.q) && QUALITIES[r.eff.q].family !== 'dim' && r.score >= ODD_FLOOR)
    .sort((a, b) => worth(b) - worth(a))[0] ?? null;
}

/**
 * Top suggestions with variety: 3–5 entries pointing different ways, and at times one twist out of the key (see pickVaried).
 * all = the rated candidates, when the caller has them already.
 */
export function suggest(ctx, { count = 5, all = scoreCandidates(ctx) } = {}) {
  return pickVaried(all, ctx, count);
}

/** Replacement candidates for a position, rated against both neighbours. */
export function suggestReplace(ctx, { count = 8, all = scoreCandidates(ctx) } = {}) {
  // Variety first (the same directions as for a new chord), then fill up with the rest by score.
  const out = pickVaried(all, ctx, Math.min(5, count));
  const seen = new Set(out.map(r => chordSymbol(r.eff)));
  const roots = new Set(out.map(r => pc(r.eff.root)));
  // Other roots first (still no duplicate roots among the first five), then variants.
  for (const distinct of [true, false]) for (const r of all) {
    if (out.length >= count) break;
    const sym = chordSymbol(r.eff);
    if (seen.has(sym) || (distinct && roots.has(pc(r.eff.root))) || r.score < 0.05) continue;
    if (distinct && out.length < 5 && ctx.prev && pc(r.eff.root) === pc(ctx.prev.root)) continue;
    seen.add(sym); roots.add(pc(r.eff.root)); out.push(r);
  }
  return out;
}

// ------------------------------------------------------------------ reasons
function heldNames(r, ctx) {
  if (!ctx.prevVoicing) return [];
  const prevSet = new Set(ctx.prevVoicing.upper);
  const names = [];
  for (const m of r.voicing.upper) if (prevSet.has(m) && !names.includes(mod(m, 12))) names.push(mod(m, 12));
  return names;
}

function spellPc(p, chord) {
  // Spell a pitch class as it appears in the chord (C♯ in A7, D♭ in B♭m).
  const tones = [];
  for (const t of QUALITIES[chord.q].tones) tones.push(transpose(chord.root, t.steps, t.semis));
  const f = tones.find(t => pc(t) === p);
  return f ? noteName(f) : null;
}

const isColour = (r, key) => { const c = colourChord(key); return !!c && r.analysis.diatonic && !r.chord.bass && pc(c.root) === pc(r.chord.root); };

function explain(r, ctx, prevE, nextE, tPrev) {
  const key = ctx.key;
  const name = chordSymbol(r.eff);
  const prevName = prevE ? chordSymbol(prevE) : null;
  const tonic = tonicChord(key);
  const held = heldNames(r, ctx).map(p => spellPc(p, r.eff)).filter(Boolean);
  const params = { chord: name, prev: prevName, next: nextE ? chordSymbol(nextE) : null, home: chordSymbol(tonic), notes: held.join(', '), n: held.length };
  const an = r.analysis;
  // A secondary dominant on the tonic (C7 = V7/IV in C) is never "home", however low its tension.
  const isT = isTonic(r.eff, key) || (r.eff.root.l === key.tonic.l && r.eff.root.a === key.tonic.a && !r.eff.bass && r.tension < 0.15 && an.kind !== 'secondary');
  if (r.line) {
    const chords = [...historyOf(ctx).map(c => effectiveChord(c, key, ctx.sectionTex ?? 1)), r.eff].slice(-r.line.notes.length);
    const notes = r.line.notes.slice(-chords.length);
    params.line = notes.map((m, i) => spellPc(mod(m, 12), chords[i])).filter(Boolean).join('–');
  }
  let reason, tag;
  const prevAn = prevE ? analyze(prevE, key) : null;
  if (prevAn && prevAn.key === 'V' && ['vi', 'VI', 'bVI'].includes(an.key)) { reason = 'deceptive'; tag = 'deceptive'; }
  else if (prevE && tPrev >= 0.45 && r.att >= 1.3 && r.tension < 0.3 && isT) { reason = 'resolves'; tag = 'resolution'; }
  else if (r.idiom) {
    reason = MODE_IDIOMS[key.mode]?.includes(r.idiom.idiom) ? 'modeIdiom' : 'idiom'; tag = reason;
    params.idiom = r.idiom.idiom.name; params.seq = idiomChords(r.idiom.idiom, key, r.idiom.start).map(c => chordSymbol(c)).join('–');
  }
  else if (r.arrives) { reason = r.line ? 'arrivesLine' : 'arrives'; tag = 'resolution'; }
  else if (r.line) { reason = 'line'; tag = 'line'; }
  else if (r.turn && isSus(ctx.prev.q)) { reason = 'settles'; tag = 'resolution'; }
  else if (isColour(r, key)) { reason = 'modeColour'; tag = 'modeColour'; params.mode = modeName(key.mode); }
  else if (r.passing) { reason = 'passingDim'; tag = 'bass'; params.target = chordSymbol(effectiveChord(r.passing, key, ctx.sectionTex ?? 1)); }
  else if (r.tritoneSub) { reason = 'tritoneSub'; tag = 'tension'; }
  else if (r.chord.bass && (r.stepIn || r.stepOut)) {
    reason = 'bassLine'; tag = 'bass';
    params.bass = noteName(r.chord.bass);
  }
  else if (an.kind === 'secondary') { reason = 'secondary'; tag = 'secondary'; params.target = an.key.split('/')[1]; }
  else if (an.kind === 'borrowed' && borrowedFrom(r.eff, key)) {
    const from = borrowedFrom(r.eff, key).mode === 'major' ? 'Major' : 'Minor';
    reason = (isModal(key) ? 'parallel' : 'borrowedFrom') + from; tag = 'borrowed';
    params.tonic = noteName(key.tonic);
  }
  else if (an.kind === 'chromatic' || an.kind === 'borrowed') { reason = 'chromatic'; tag = 'borrowed'; }
  else if (nextE && r.attOut >= 1.3) { reason = 'leadsInto'; tag = 'leads'; }
  else if (isSus(r.eff.q)) { reason = 'suspended'; tag = 'suspended'; }
  else if (isT && prevE) { reason = 'home'; tag = 'home'; }
  else if (!prevE && isT) { reason = 'start'; tag = 'home'; }
  else if (r.phrase === 'halfCadence' && r.tension >= 0.45) { reason = 'halfCadence'; tag = 'tension'; }
  else if (r.tension >= 0.5) { reason = 'buildsTension'; tag = 'tension'; }
  else if (prevE && r.brightness - brightness(prevE, key) >= 0.22) { reason = 'towardLight'; tag = 'light'; }
  else if (prevE && brightness(prevE, key) - r.brightness >= 0.22) { reason = 'towardShadow'; tag = 'shadow'; }
  else if (['ii', 'IV', 'iv', 'ii°'].includes(an.key)) { reason = 'predominant'; tag = 'away'; }
  else { reason = 'gentle'; tag = 'gentle'; }
  return { reason: { key: 'reason.' + reason, params, keeps: held.length ? held : null }, tag: 'tag.' + tag };
}

