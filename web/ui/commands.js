// What the buttons, menus and keys do.

import { t } from '../i18n/strings.js';
import { genreName } from './names.js';
import { setColors } from './colors.js';
import { keyLong } from './panels.js';
import { chordsEqual, cloneChord } from '../engine/chords.js';
import { getGenre } from '../engine/genres.js';
import { keyName } from '../engine/keys.js';
import { applyModulation, entryOf, plainKey, removeModulation, seamPreview } from '../engine/modulation.js';
import { pc } from '../engine/pitch.js';
import { MAX_SECTION_BEATS, fromJSON, insertChord, partList, removeChord, replaceChord, roughVoicings, setBeats, smoothVoicings, toJSON, transposeSections, voiceSong } from '../engine/song.js';
import { commit, storedColors } from './edits.js';
import { K, pendingIndex, playedIndex, settlePlayed } from './keys.js';
import { auditionInContext, cancelHover, hearOnce, playSteps } from './listening.js';
import { $, S, following, host, prof, sec } from './state.js';
import { render, renderMain, renderSide, showBranches } from './view.js';

/** Identifies a chord of the open section as heard: its place and its notes. */
export const chordKey = (idx, vo) => `${S.si}:${idx}:${vo.notes.join(',')}`;

export function selectChord(part, idx, { audition = true } = {}) {
  part = part === 'body' ? 'body' : Number(part);
  S.sel = { part, idx: Number(idx) };
  S.patternMenu = false;
  S.ghostsOpen = true;
  S.edMode = 'replace';
  S.hoverGhost = null;
  settlePlayed();
  cancelHover();
  if (audition && !S.play && !following()) {
    const vo = voiceSong(S.song)[S.si].body[idx];
    if (vo) hearOnce(chordKey(idx, vo), () => host.audition(vo.notes));
  }
  render();
  scrollToSel();
}

export function applyGhost(i) {
  const r = S.ghostList[i];
  if (!r) return;
  if (r.midi) K.played = null;
  settlePlayed();
  if (S.sel && S.edMode === 'replace') replaceSelected(r.chord); else insertSuggestion(r);
}

export function playGhostInContext(i) {
  const r = S.ghostList[i];
  if (r) auditionInContext(S.ghostCtx?.prevVoicing, r.voicing, S.ghostCtx?.nextVoicing);
}

/** Enter: keep the chord played on the keyboard — in place of the selected one, or as the next chord. */
export function acceptPlayed() {
  const i = S.sel && S.edMode === 'replace' ? pendingIndex() : S.ghostsOpen && !S.play ? playedIndex() : -1;
  if (i < 0) return false;
  applyGhost(i);
  return true;
}

/** Esc or a click elsewhere: the selected chord stays as it was. */
export function dropPlayed({ redraw = true } = {}) {
  if (!K.pending) return false;
  settlePlayed();
  if (redraw) render();
  return true;
}

/** Highlight the hovered candidate in both lists without re-rendering them (keeps the pointer's target alive). */
export function markHover() {
  document.querySelectorAll('#chordPop [data-alt], #sidePanel [data-sug]').forEach(el => el.classList.toggle('hover', +(el.dataset.alt ?? el.dataset.sug) === (S.hoverGhost ?? pendingIndex())));
}

export function setEdMode(mode) { S.edMode = mode; settlePlayed(); S.ghostsOpen = true; S.hoverGhost = null; render(); showBranches(); }

export function openAppend() { S.sel = null; S.edMode = 'insert'; S.ghostsOpen = true; S.hoverGhost = null; render(); showBranches(); }

export function closeGhosts() { settlePlayed(); S.ghostsOpen = false; S.hoverGhost = null; S.sel = null; render(); }

export function insertSuggestion(r) {
  const s = sec();
  const chord = cloneChord(r.chord, { beats: r.chord.beats || prof().beatsPerChord || 4 });
  if (totalBeats(s) + chord.beats > MAX_SECTION_BEATS) { S.message = t('sec.full'); render(); return; }
  commit(() => {
    let part = 'body', idx = s.chords.length;
    if (S.sel) { part = S.sel.part; idx = S.sel.idx + 1; }
    insertChord(s, part, idx, chord);
    S.sel = { part, idx };
    S.ghostsOpen = true;
    S.edMode = 'insert';
  });
  const v = voiceSong(S.song)[S.si];
  const vo = v.body[S.sel.idx];
  if (vo) host.audition(vo.notes);
  showBranches();
}

export function totalBeats(s) { return s.chords.reduce((a, c) => a + c.beats, 0); }

export function insertWritten(chord) {
  const r = { chord: cloneChord(chord, { beats: prof().beatsPerChord || 4 }) };
  insertSuggestion(r);
}

export function replaceSelected(chord) {
  if (!S.sel) return;
  S.hoverGhost = null; S.palPreview = null; S.hoverCell = null; cancelHover();
  commit(() => replaceChord(sec(), S.sel.part, S.sel.idx, cloneChord(chord)));
  const v = voiceSong(S.song)[S.si];
  const vo = v.body[S.sel.idx];
  if (vo) host.audition(vo.notes);
}

export function deleteSelected() {
  if (!S.sel) return;
  const { part, idx } = S.sel;
  commit(() => {
    removeChord(sec(), part, idx);
    const list = partList(sec(), part);
    if (list.length) S.sel = { part, idx: Math.max(0, idx - 1) }; else { S.sel = null; S.ghostsOpen = false; }
  });
}

/** Voices the section anew as a whole: chords put in one by one were each led only from those before. */
export function smoothSection() {
  const n = roughVoicings(S.song, S.si);
  if (n) commit(() => smoothVoicings(S.song, S.si), t('roll.smoothed', { n }), { revoiced: true });
}

export function setLength(delta) {
  if (!S.sel) return;
  const list = partList(sec(), S.sel.part);
  const c = list[S.sel.idx];
  if (delta > 0 && totalBeats(sec()) + delta * S.snap > MAX_SECTION_BEATS) { S.message = t('sec.full'); render(); return; }
  commit(() => setBeats(sec(), S.sel.part, S.sel.idx, c.beats + delta * S.snap));
}

export function switchSection(i) {
  S.si = i; S.sel = null; S.patternChord = null; S.ghostsOpen = !S.song.sections[i].chords.length;
  S.modTarget = null; S.modPick = false;
  render();
  $('#stageScroll').scrollLeft = 0;
}

export function setSectionKeyCmd(k) {
  let changed = null;
  commit(() => {
    const at = entryOf(S.song, S.si), s = S.song.sections[at], sameTonic = pc(s.key.tonic) === pc(k.tonic), before = s.chords;
    S.si = plainKey(S.song, at, k);
    if (sameTonic) changed = s.chords.filter((c, i) => !chordsEqual(c, before[i])).length;
  });
  S.message = changed == null ? t('key.changed', { key: keyLong(k) }) : t('key.refitted', { key: keyLong(k), n: changed });
  renderMain();
}

export function transposeSong(k) {
  commit(() => transposeSections(S.song, sec().key, k));
}

export function setGenre(id) {
  const g = getGenre(id);
  commit(() => { S.song.genre = g.id; S.song.tempo = g.profile.tempo; }, genreName(g));
  host.setTempo(S.song.tempo);
}

function scrollToSel() {
  requestAnimationFrame(() => {
    const el = document.querySelector('#stage .gem.sel');
    const sc = $('#stageScroll');
    if (!el || !sc) return;
    const r = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
    if (r.right > sr.right - 260) sc.scrollLeft += r.right - sr.right + 300;
    if (r.left < sr.left + 60) sc.scrollLeft -= sr.left - r.left + 120;
  });
}

// ---------------------------------------------------------------- modulation
const modAt = () => entryOf(S.song, S.si);

export function pickModKey(k) {
  if (!modAt()) { setSectionKeyCmd(k); return; }
  S.modTarget = k; S.modPick = false;
  renderSide();
  $('#sidePanel').scrollTop = 0;
}

const modTarget = () => S.modTarget ?? S.song.sections[modAt()].key;

export function playSeam(i) {
  const p = S.modPaths?.[i];
  if (!p?.available) return;
  playSteps(seamPreview(S.song, modAt(), modTarget(), p).map(e => ({ notes: e.voicing.notes, beats: Math.min(e.beats, 3) })), S.song.tempo);
}

export function applyPath(i) {
  const p = S.modPaths[i], to = modTarget();
  S.modTarget = null;
  commit(() => { S.si = applyModulation(S.song, modAt(), to, p); S.sel = null; S.ghostsOpen = false; }, t('mod.applied', { to: keyName(to), path: t('mod.path.' + p.id) }));
}

export function dropModulation() {
  S.modTarget = null;
  commit(() => { S.si = removeModulation(S.song, modAt()); S.sel = null; });
}

// ---------------------------------------------------------------- files
export async function saveFile() {
  const name = (S.song.title || 'song').replace(/[^\w-]+/g, '_') + '.bullfinch.json';
  if (await host.saveFile(name, toJSON(S.song))) { S.message = t('file.saved', { file: name }); render(); }
}

export function loadFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  file.text().then(txt => {
    try { const song = fromJSON(txt); commit(() => { S.song = song; S.si = 0; S.sel = null; }, '', { opened: true }); setColors(storedColors(song)); S.message = t('file.loaded'); render(); }
    catch (err) { S.message = t('file.error', { msg: err.message }); render(); }
  });
  e.target.value = '';
}
