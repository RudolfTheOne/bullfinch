// The place in the song that suggestions are for, and the lists made for it.

import { sectionView } from './view-model.js';
import { QUALITIES, chordSymbol } from '../engine/chords.js';
import { effectiveChord } from '../engine/keys.js';
import { slotIn } from '../engine/keyboard.js';
import { partList, voiceSong } from '../engine/song.js';
import { writtenChord } from '../engine/keyboard.js';
import { candidatePool, scoreCandidates, suggest, suggestReplace } from '../engine/suggest.js';
import { K } from './keys.js';
import { S, prof, sec } from './state.js';

const voicingIn = (v, part, idx) => v.body[idx];

/** Neighbours for "what comes after the selection" (or after the section end / the previous section). */
export function contextAfter(sel) {
  const s = sec();
  const voiced = voiceSong(S.song);
  const v = voiced[S.si];
  let prev = null, prevV = null, next = null, nextV = null, nextKey = s.key, prev2 = null, start = null, history = [];
  const fol = part => { const f = followerOf(part); if (f) { next = f.chord; nextKey = f.key; nextV = f.voicing; } };
  const beatsBefore = (list, i) => list.slice(0, i).reduce((a, c) => a + c.beats, 0);
  if (sel) {
    const list = partList(s, sel.part);
    prev = list[sel.idx]; prevV = voicingIn(v, sel.part, sel.idx);
    prev2 = list[sel.idx - 1] || null; start = beatsBefore(list, sel.idx + 1);
    history = list.slice(Math.max(0, sel.idx - 3), sel.idx + 1);   // idioms look up to 4 chords back
    if (sel.idx + 1 < list.length) { next = list[sel.idx + 1]; nextV = voicingIn(v, sel.part, sel.idx + 1); }
    else fol(sel.part);
  } else if (s.chords.length) {
    // Nothing selected: continue after the end of the section.
    const i = s.chords.length - 1;
    prev = s.chords[i]; prevV = v.body[i]; prev2 = s.chords[i - 1] || null; start = beatsBefore(s.chords, i + 1);
    history = s.chords.slice(Math.max(0, i - 3));
    fol('body');
  } else {
    const p = S.song.sections[S.si - 1];
    if (p) { prevV = voiced[S.si - 1].last; prev = p.chords[p.chords.length - 1] || null; }
    const n = S.song.sections[S.si + 1];
    if (n && n.chords[0]) { next = n.chords[0]; nextKey = n.key; }
    start = 0;
  }
  // Place in the phrase: inserting makes the section grow, so its length is not fixed (no `total`).
  const position = { start, beats: prof().beatsPerChord || 4 };
  const voicings = v.body.slice(0, sel ? sel.idx + 1 : undefined).slice(-4);
  return { key: s.key, profile: prof(), sectionTex: s.texture, prev, prevVoicing: prevV, next, nextVoicing: nextV, nextKey, prev2, history, position, voicings, slot: slotAt(sel ? sel.idx + 1 : s.chords.length, false) };
}

const slotAt = (at, replace) => slotIn(S.song, S.si, at, replace, prof().register).slot;

/** What follows the end of the section: the next section's first chord. Null at the song end. */
function followerOf() {
  const voiced = voiceSong(S.song);
  const n = S.song.sections[S.si + 1];
  if (!n || !n.chords[0]) return null;
  return { chord: n.chords[0], key: n.key, voicing: voiced[S.si + 1].body[0] };
}

function decorate(list) {
  return list.map(r => ({ ...r, name: chordSymbol(r.eff), sus: QUALITIES[r.eff.q].family === 'sus' }));
}

export function computeSuggestions() {
  const ctx = contextAfter(S.sel);
  const beats = prof().beatsPerChord || 4;
  const rated = { insert: scoreCandidates(ctx), replace: null };
  S.sugList = decorate(suggest(ctx, { count: 5, all: rated.insert })).map(r => ({ ...r, chord: { ...r.chord, beats: Math.min(beats, 16) } }));
  S.sugCtx = ctx;
  if (S.sel) {
    const s = sec();
    const list = partList(s, S.sel.part);
    const v = voiceSong(S.song)[S.si];
    const vo = (part, idx) => voicingIn(v, part, idx);
    let prev = null, prevV = null, next = null, nextV = null;
    if (S.sel.idx > 0) { prev = list[S.sel.idx - 1]; prevV = vo(S.sel.part, S.sel.idx - 1); }
    let nextKey = s.key;
    if (S.sel.idx + 1 < list.length) { next = list[S.sel.idx + 1]; nextV = vo(S.sel.part, S.sel.idx + 1); }
    else { const f = followerOf(S.sel.part); if (f) { next = f.chord; nextV = f.voicing; nextKey = f.key; } }
    const prev2 = list[S.sel.idx - 2] || null;
    const history = list.slice(Math.max(0, S.sel.idx - 4), S.sel.idx);
    const position = { start: list.slice(0, S.sel.idx).reduce((a, c) => a + c.beats, 0), beats: list[S.sel.idx].beats, total: list.reduce((a, c) => a + c.beats, 0) };
    S.repCtx = { key: s.key, profile: prof(), sectionTex: s.texture, prev, next, nextKey, prevVoicing: prevV, nextVoicing: nextV, prev2, history, position, voicings: v.body.slice(Math.max(0, S.sel.idx - 4), S.sel.idx), slot: slotAt(S.sel.idx, true) };
    rated.replace = scoreCandidates(S.repCtx);
    S.replaceList = decorate(suggestReplace(S.repCtx, { count: 9, all: rated.replace }));
  } else { S.replaceList = []; S.repCtx = null; }
  if (S.sel && S.edMode === 'replace') {
    const cur = findNode(sectionView(S.song, S.si), S.sel);
    S.ghostList = S.replaceList.filter(r => r.name !== cur?.name).slice(0, 7);
    S.ghostCtx = S.repCtx;
  } else { S.ghostList = S.sugList; S.ghostCtx = S.sugCtx; }
  // The rest of the pool, listed in the side panel; the stage shows only the best few.
  const replacing = S.sel && S.edMode === 'replace';
  const shown = new Set(S.ghostList.map(r => r.name));
  if (replacing) { const cur = findNode(sectionView(S.song, S.si), S.sel); if (cur) shown.add(cur.name); }
  else if (ctx.prev) shown.add(chordSymbol(effectiveChord(ctx.prev, sec().key, sec().texture)));   // not the chord we continue from
  const seen = new Set();
  S.moreList = decorate(replacing ? rated.replace : rated.insert).filter(r => { if (shown.has(r.name) || seen.has(r.name)) return false; seen.add(r.name); return true; })
    .map(r => replacing ? r : { ...r, chord: { ...r.chord, beats: Math.min(prof().beatsPerChord || 4, 16) } });
  addPlayed(replacing);
}

/**
 * The last chord played on the MIDI keyboard, first among the suggestions: in place of the selected chord, or
 * else after the end of the section. Rated and explained like every other; a chord already listed is only marked.
 */
function addPlayed(replacing) {
  const played = K.played, s = sec();
  if (!played || played.si !== S.si || K.mode !== 'assist') return;
  const ctx = replacing ? S.repCtx : S.sugCtx;
  const current = replacing ? partList(s, S.sel.part)[S.sel.idx] : null;
  if (!ctx || (current && chordSymbol(effectiveChord(current, s.key, s.texture)) === played.name)) return;
  const known = S.ghostList.findIndex(r => r.name === played.name);
  if (known >= 0) { S.ghostList = [{ ...S.ghostList[known], midi: true, tag: 'tag.midi' }, ...S.ghostList.filter((_, i) => i !== known)]; return; }
  const beats = current ? current.beats : Math.min(prof().beatsPerChord || 4, 16);
  const chord = writtenChord(played.chord, s, beats);
  const rated = scoreCandidates(ctx, [...candidatePool(ctx.key, beats, ctx.profile), chord]).find(r => chordSymbol(r.eff) === played.name);
  if (!rated) return;
  S.ghostList = [{ ...decorate([rated])[0], chord, midi: true, tag: 'tag.midi' }, ...S.ghostList];
  S.moreList = S.moreList.filter(r => r.name !== played.name);
}

export function findNode(view, sel) {
  if (!sel) return null;
  return view.body[sel.idx] || null;
}
