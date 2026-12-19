// Main application: state, commands (with undo), rendering, events.

import { t } from '../i18n/strings.js';
import { setColors, colors, themeDefaults } from './colors.js';
import { THEMES, THEME_IDS, DEFAULT_THEME, themeId, setThemeId } from './theme.js';
import { demoSong, emptySong, voiceSong, timeline, toJSON, fromJSON, cloneSong, makeSection, partList, insertChord, removeChord, replaceChord, setBeats, moveSection, setSectionKey, genreProfile, eff, moveChord, compileSequence, notesOf, beatInPass, transposeSections, MAX_SECTION_BEATS } from '../engine/song.js';
import { suggest, suggestReplace, scoreCandidates } from '../engine/suggest.js';
import { modulationPaths, applyModulation, clearBridge, seamPreview } from '../engine/modulation.js';
import { allKeys, keyName, effectiveChord, tonicChord, analyze, inKey } from '../engine/keys.js';
import { tension as tensionOf, isDramatic } from '../engine/tension.js';
import { cloneChord, chordSymbol, QUALITIES, newChordId, parseChord } from '../engine/chords.js';
import { brightness, brightnessToZ } from '../engine/brightness.js';
import { getGenre, GENRE_FAMILIES } from '../engine/genres.js';
import { sectionView, stageNodes } from './view-model.js';
import { renderStage, stagePlayhead, makeGeometry, GEO, FRONT, slotSpan } from './scene.js';
import { renderRoll, rollPlayhead } from './pianoroll.js';
import { renderGrid, renderCircle, gridChord, circleChord } from './palette.js';
import { renderSectionMap, renderStageHead, renderTexture, renderEditor, renderSuggestPanel, renderMorePanel, renderModPanel, renderStatus, genreOptions, secName, useSongForNames, renderChordPop, renderUpdate, esc } from './panels.js';
import { genreDemo } from '../engine/demo.js';
import { renderSampler } from './sampler.js';
import { renderPatterns, renderPatternColumns, renderViewBar } from './patterns.js';
import { getPattern, addUserPatterns } from '../engine/patterns.js';
import { createHost } from '../audio/host.js';
import { sectionName } from './names.js';
import { installTooltips } from './tooltip.js';

const THEME_KEY = 'theme', HOVER_KEY = 'hover', MAP_KEY = 'map', SIDE_KEY = 'side', LIKED_KEY = 'favouritePatterns';   // preference names, see host.getPref

const $ = sel => document.querySelector(sel);
const host = createHost();

// ---------------------------------------------------------------- state
const S = {
  song: null, si: 0, sel: null, ghostsOpen: false, ghosts: [], hoverGhost: null, sugList: [], replaceList: [],
  tab: 'suggest', palView: 'grid', modTarget: null, modPaths: null, hoverPath: null,
  // edMode: what the branches do for the selected chord: 'replace' it (default on click) or 'insert' after it.
  mainView: 'chords', patternKind: 'fit', patternFilter: { group: null, length: null, search: '' }, patternChord: null, favourites: new Set(), mapOpen: false, sideOpen: true,
  edMode: 'replace', ghostList: [], ghostCtx: null, keyScope: 'section', hoverCell: null, palPreview: null,
  hover: true, zoom: null, snap: 1, view: 'map', cvd: 'none',
  // playMode and follow only matter in the plugin; transport = the last position reported by it.
  // waiting = a new instance that has not been touched: it stays silent until the first edit.
  playMode: 'section', playTarget: 0, follow: true, waiting: false, repeat: true, piano: true, transport: null, timeline: [], sequence: null, pointerBusy: false,
  play: null, playStep: -1, playBeat: null, message: '', geometry: null, viewModel: null,
};
const undo = [], redo = [];

function commit(fn, msg = '') {
  undo.push(JSON.stringify(S.song));
  if (undo.length > 120) undo.shift();
  redo.length = 0;
  fn();
  // A new instance joins in once somebody works in it.
  if (S.waiting) { S.waiting = false; S.follow = true; }
  S.message = msg;
  persist();
  render();
}
/** edited = false when a song was only opened: the host's project has not changed then. */
function persist({ edited = true } = {}) {
  S.timeline = timeline(S.song).events;
  const compiled = S.sequence = compileSequence(S.song);
  compiled.sections.forEach((c, i) => { c.name = sectionName(S.song, i); });
  host.saveState(toJSON(S.song), compiled, edited);
}
/** Colours chosen in the sampler belong to the song, per theme. */
function keepColors() { S.song.ui = { themeColors: { ...S.song.ui?.themeColors, [themeId()]: colorsOverride() } }; persist(); }
function colorsOverride() { const c = colors(), d = themeDefaults(), o = {}; for (const k in c) if (c[k] !== d[k]) o[k] = c[k]; return o; }
function storedColors(song = S.song) { return song.ui?.themeColors?.[themeId()] || {}; }
/** Switch the visual theme (a preference of this computer, not of the song). */
function applyTheme(id, { save = true } = {}) {
  setThemeId(id);
  if (save) host.setPref(THEME_KEY, themeId());
  setColors(storedColors());
  const sel = $('#themeSel');
  if (sel) sel.innerHTML = THEME_IDS.map(k => `<option value="${k}"${k === themeId() ? ' selected' : ''}>${esc(THEMES[k].name)}</option>`).join('');
}
function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(S.song)); S.song = JSON.parse(undo.pop()); clampSel(); persist(); render(); }
function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(S.song)); S.song = JSON.parse(redo.pop()); clampSel(); persist(); render(); }

const clips = () => host.isPlugin ? S.sequence : null;
const sec = () => S.song.sections[S.si];
const prof = () => genreProfile(S.song);
function clampSel() {
  S.si = Math.max(0, Math.min(S.si, S.song.sections.length - 1));
  if (S.patternChord >= sec().chords.length) S.patternChord = null;
  if (S.sel) { const list = partList(sec(), S.sel.part); if (!list || S.sel.idx >= list.length) { S.sel = null; S.ghostsOpen = false; } }
}

// ---------------------------------------------------------------- context for suggestions
const voicingIn = (v, part, idx) => v.body[idx];
/** Neighbours for "what comes after the selection" (or after the section end / the previous section). */
function contextAfter(sel) {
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
  return { key: s.key, profile: prof(), sectionTex: s.texture, prev, prevVoicing: prevV, next, nextVoicing: nextV, nextKey, prev2, history, position };
}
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
function computeSuggestions() {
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
    S.repCtx = { key: s.key, profile: prof(), sectionTex: s.texture, prev, next, nextKey, prevVoicing: prevV, nextVoicing: nextV, prev2, history, position };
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
}

// ---------------------------------------------------------------- audio helpers
let hoverTimer = null;
function hoverAudition(fn) {
  clearTimeout(hoverTimer);
  if (!S.hover || S.play || following()) return;
  hoverTimer = setTimeout(fn, 240);
}
function cancelHover() { clearTimeout(hoverTimer); }
/** Hover = the one chord, short, once per entry. */
function hoverChord(notes) { hoverAudition(() => host.audition(notes, { dur: 1.1 })); }
/** The first bars of the section in another pattern, or from the chord whose pattern is being chosen. */
function auditionPattern(id) {
  if (S.play || following() || !sec().chords.length) return;
  const song = cloneSong(S.song), section = song.sections[S.si], at = S.patternChord;
  if (at == null) section.pattern = id; else section.chords[at].pattern = id;
  const events = timeline(song, { mode: 'section', sectionIdx: S.si }).events.slice(at ?? 0), first = events[0].startBeat;
  // Long patterns get four bars, so that more than the opening is heard.
  const length = Math.min(16, Math.max(8, events[0].beats, getPattern(id).bars * 4));
  host.auditionNotes(notesOf(song, events).map(n => ({ ...n, start: n.start - first })).filter(n => n.start < length)
    .map(n => ({ ...n, beats: Math.min(n.beats, length - n.start) })), S.transport?.bpm || S.song.tempo);
}
function leaveHover() { cancelHover(); host.stopAudition(); }
/** steps = [{ notes, beats }], one chord after another. */
function playSteps(steps, tempo) {
  let start = 0;
  host.auditionNotes(steps.flatMap(({ notes, beats }) => {
    const at = start;
    start += beats;
    return [...notes].sort((a, b) => a - b).map(note => ({ start: at, beats, note, velocity: 0.68 }));
  }), tempo);
}
function auditionInContext(prevV, v, nextV = null) {
  const steps = [];
  if (prevV) steps.push({ notes: prevV.notes, beats: 1 });
  steps.push({ notes: v.notes, beats: 2 });
  if (nextV) steps.push({ notes: nextV.notes, beats: 1.5 });
  playSteps(steps, Math.max(80, S.song.tempo));
}

// ---------------------------------------------------------------- commands
function selectChord(part, idx, { audition = true } = {}) {
  part = part === 'body' ? 'body' : Number(part);
  S.sel = { part, idx: Number(idx) };
  S.ghostsOpen = true;
  S.edMode = 'replace';
  S.hoverGhost = null;
  if (audition && !S.play && !following()) {
    const v = voiceSong(S.song)[S.si];
    const vo = v.body[idx];
    if (vo) host.audition(vo.notes);
  }
  render();
  scrollToSel();
}
function applyGhost(i) {
  const r = S.ghostList[i];
  if (!r) return;
  if (S.sel && S.edMode === 'replace') replaceSelected(r.chord); else insertSuggestion(r);
}
function playGhostInContext(i) {
  const r = S.ghostList[i];
  if (r) auditionInContext(S.ghostCtx?.prevVoicing, r.voicing, S.ghostCtx?.nextVoicing);
}
/** Highlight the hovered candidate in both lists without re-rendering them (keeps the pointer's target alive). */
function markHover() {
  document.querySelectorAll('#chordPop [data-alt], #sidePanel [data-sug]').forEach(el => el.classList.toggle('hover', +(el.dataset.alt ?? el.dataset.sug) === S.hoverGhost));
}
function setEdMode(mode) { S.edMode = mode; S.ghostsOpen = true; S.hoverGhost = null; render(); }
function openAppend() { S.sel = null; S.edMode = 'insert'; S.ghostsOpen = true; S.hoverGhost = null; render(); requestAnimationFrame(() => { const sc = $('#stageScroll'); sc.scrollLeft = sc.scrollWidth; }); }
function closeGhosts() { S.ghostsOpen = false; S.hoverGhost = null; S.sel = null; render(); }

function insertSuggestion(r) {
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
  scrollToSel();
}
function totalBeats(s) { return s.chords.reduce((a, c) => a + c.beats, 0); }

function insertWritten(chord) {
  const r = { chord: cloneChord(chord, { beats: prof().beatsPerChord || 4 }) };
  insertSuggestion(r);
}
function replaceSelected(chord) {
  if (!S.sel) return;
  S.hoverGhost = null; S.palPreview = null; S.hoverCell = null; cancelHover();
  commit(() => replaceChord(sec(), S.sel.part, S.sel.idx, cloneChord(chord)));
  const v = voiceSong(S.song)[S.si];
  const vo = v.body[S.sel.idx];
  if (vo) host.audition(vo.notes);
}
function deleteSelected() {
  if (!S.sel) return;
  const { part, idx } = S.sel;
  commit(() => {
    removeChord(sec(), part, idx);
    const list = partList(sec(), part);
    if (list.length) S.sel = { part, idx: Math.max(0, idx - 1) }; else { S.sel = null; S.ghostsOpen = false; }
  });
}
function setLength(delta) {
  if (!S.sel) return;
  const list = partList(sec(), S.sel.part);
  const c = list[S.sel.idx];
  commit(() => setBeats(sec(), S.sel.part, S.sel.idx, c.beats + delta * S.snap));
}

function switchSection(i) {
  S.si = i; S.sel = null; S.patternChord = null; S.ghostsOpen = !S.song.sections[i].chords.length;
  S.modTarget = null; S.modPaths = null;
  render();
  $('#stageScroll').scrollLeft = 0;
}

function setSectionKeyCmd(k) {
  commit(() => {
    const s = sec();
    const from = s.key;
    setSectionKey(s, k, { transposeChords: true });
    s.arrival = null;
    S.si = clearBridge(S.song, S.si);   // a last pass split off for the bridge merges back
  }, t('key.change') + ': ' + keyName(k));
}
function transposeSong(k) {
  commit(() => transposeSections(S.song, sec().key, k));
}

// ---------------------------------------------------------------- playback
/** True while the host's transport is running and Bullfinch plays along. */
const following = () => S.follow && !!S.transport?.playing;

const songEnded = () => following() && S.playMode === 'song' && !S.repeat && S.transport.beat == null && S.timeline.length > 0;

/** Tells the plugin what to play with the host's transport. */
function syncPlayback() {
  if (S.playMode === 'section') S.playTarget = S.si;
  host.setPlayback({ mode: S.playMode, section: S.playTarget ?? S.si, follow: S.follow, waiting: S.waiting, repeat: S.repeat, piano: S.piano });
}
/** Position reported by the plugin while it follows the host: { playing, bpm, beat }, beat in song time. */
function onTransport(tr) {
  const was = S.transport;
  S.transport = tr;
  if (was?.playing !== tr.playing || was?.bpm !== tr.bpm) renderHeader();
  if (S.waiting && !!was?.playing !== !!tr.playing && !S.pointerBusy) renderMain();   // the status line says why it is silent
  if ((was?.beat == null) !== (tr.beat == null) && !S.pointerBusy && !S.playing) renderMain();
  if (S.play) return;
  const i = following() && tr.beat != null ? S.timeline.findIndex(e => tr.beat >= e.startBeat && tr.beat < e.startBeat + e.beats) : -1;
  const e = S.timeline[i];
  if (!e) { if (S.playing) { S.playing = null; S.playBeat = null; S.playStep = -1; if (!S.pointerBusy) render(); } return; }
  const stepChanged = S.playStep !== i;
  S.playStep = i;
  const editing = S.sel || S.ghostsOpen || S.pointerBusy;
  const turned = e.si !== S.si && S.playMode === 'song' && !editing;
  if (turned) S.si = e.si;
  if (e.si === S.si) {
    S.playing = { part: e.part, idx: e.idx, pass: e.pass };
    S.playBeat = beatInPass(S.song, e) + tr.beat - e.startBeat;
  } else { S.playing = null; S.playBeat = null; }
  // While something is being edited, redrawing on every tick would fight with the pointer.
  if (turned) render();
  else if (!S.pointerBusy && (stepChanged || !editing)) renderLive(stepChanged);
}

function playSection() {
  S.playMode = 'section';
  if (following()) { render(); return; }
  const tl = timeline(S.song, { mode: 'section', sectionIdx: S.si });
  startPlay(tl.events, true, 'section');
}
function playSongFromHere() {
  S.playMode = 'song';
  if (following()) { render(); return; }
  let startPart = 'body', startIdx = 0;
  if (S.sel) { startPart = S.sel.part; startIdx = S.sel.idx; }
  const tl = timeline(S.song, { mode: 'song', sectionIdx: S.si, startPart, startIdx });
  startPlay(tl.events, S.repeat, 'song');
}
function startPlay(events, loop, mode) {
  if (!events.length) return;
  S.play = { mode, events };
  S.ghostsOpen = false;
  const first = events[0].startBeat, last = events[events.length - 1];
  const notes = notesOf(S.song, events).map(n => ({ ...n, start: n.start - first }));
  host.play(notes, {
    tempo: S.song.tempo, loop, beats: last.startBeat + last.beats - first,
    onBeat: beat => {
      if (!S.play) return;
      const at = beat + first, i = events.findIndex(e => at >= e.startBeat && at < e.startBeat + e.beats), e = events[i];
      const stepChanged = S.playStep !== i;
      S.playStep = i;
      if (!e) { S.playBeat = null; return; }
      if (e.si !== S.si) { S.si = e.si; S.sel = null; }
      S.playBeat = beatInPass(S.song, e) + at - e.startBeat;
      S.playing = { part: e.part, idx: e.idx, pass: e.pass };
      renderLive(stepChanged);
    },
    onEnd: () => { S.play = null; S.playing = null; S.playBeat = null; render(); },
  });
  render();
}
function stopIfPlaying() { if (S.play) { host.stop(); S.play = null; S.playing = null; S.playBeat = null; } }
function stopPlay() { host.stop(); S.play = null; S.playing = null; S.playBeat = null; render(); }

// ---------------------------------------------------------------- rendering
useSongForNames(() => S.song);
function render() {
  if (S.view === 'sampler') { $('#app').classList.add('hidden'); $('#sampler').classList.remove('hidden'); renderSamplerView(); return; }
  $('#app').classList.remove('hidden'); $('#sampler').classList.add('hidden');
  clampSel();
  syncPlayback();
  renderHeader();
  $('#sectionMap').innerHTML = renderSectionMap(S.song, S.si, S.play ? S.si : null, clips());
  drawViewBar();
  $('#sectionMap').hidden = !S.mapOpen;
  $('.work').classList.toggle('no-side', !S.sideOpen);
  $('#sideShow').hidden = S.sideOpen;
  const patterns = S.mainView === 'patterns';
  $('.work').hidden = patterns;
  $('#patterns').hidden = !patterns;
  if (patterns) { renderPatternView(); return; }
  if (S.ghostsOpen || S.tab === 'suggest' || S.sel) computeSuggestions();
  renderMain();
  renderSide();
}

function renderHeader() {
  const { famSel, subSel } = genreOptions(S.song.genre);
  $('#genreFam').innerHTML = famSel;
  $('#genreSub').innerHTML = subSel;
  const hostTempo = S.transport?.bpm;
  // With a host the tempo belongs to it, so the field would only repeat what the host already shows.
  $('.tempo').hidden = !!hostTempo;
  $('#tempo').value = S.song.tempo;
  $('#followBtn').hidden = !host.isPlugin;
  $('#followBtn').textContent = t(S.follow ? 'follow.on' : 'follow.off');
  $('#followBtn').classList.toggle('on', S.follow);
  $('#pianoBtn').hidden = !host.isPlugin;
  $('#pianoBtn').textContent = t(S.piano ? 'piano.on' : 'piano.off');
  $('#pianoBtn').classList.toggle('on', S.piano);
  $('#mapBtn').innerHTML = `<i class="chevron"></i>${esc(t('map.name'))} <small>${esc(t('map.count', { n: S.song.sections.length }))}</small>`;
  $('#mapBtn').classList.toggle('on', S.mapOpen);
  $('#mapBtn').setAttribute('aria-expanded', S.mapOpen);
  $('#repeatBtn').textContent = t(S.repeat ? 'repeat.on' : 'repeat.off');
  $('#repeatBtn').classList.toggle('on', S.repeat);
  $('#hoverBtn').textContent = t(S.hover ? 'hover.on' : 'hover.off');
  $('#hoverBtn').classList.toggle('on', S.hover);
  $('#playSec').classList.toggle('on', S.play ? S.play.mode === 'section' : host.isPlugin && S.follow && S.playMode === 'section');
  $('#playSong').classList.toggle('on', S.play ? S.play.mode === 'song' : host.isPlugin && S.follow && S.playMode === 'song');
  $('#playSec').textContent = t(S.play?.mode === 'section' ? 'transport.stop' : 'transport.loop');
  $('#playSong').textContent = t(S.play?.mode === 'song' ? 'transport.stop' : 'transport.song');
  [...$('#snapSel').options].forEach(o => { o.textContent = t('stage.snap.' + o.value); });
  $('#undoBtn').disabled = !undo.length; $('#redoBtn').disabled = !redo.length;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll('.view-tab').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
}

function geometryFor(view) {
  const scroll = $('#stageScroll');
  const rightPad = view.nextPort ? 185 : 150;
  const avail = (scroll?.clientWidth || 1000) - GEO.ox - GEO.dxz - rightPad - (view.prevPort ? 70 : 0);
  const total = Math.max(view.totalBeats + (S.ghostsOpen && !(S.sel && S.edMode === 'replace') ? (prof().beatsPerChord || 4) + 2 : 0), 8);
  const ppb = S.zoom ?? Math.max(8, Math.min(56, avail / total));   // without a zoom the whole section fits
  const inserting = S.ghostsOpen && !(S.sel && S.edMode === 'replace');
  const extra = inserting ? slotSpan(prof().beatsPerChord || 4, ppb) * ppb + 80 : 0;
  return makeGeometry({ ppb, totalBeats: view.totalBeats, chords: view.body.length, rightPad, height: Math.round(Math.max(290, Math.min(520, window.innerHeight - (S.mapOpen ? 590 : 465)))), lift: view.lift, extraRight: extra, lead: view.prevPort ? Math.max(2.4, 70 / ppb) : 0 });
}

function drawViewBar() {
  const section = sec(), own = clips();
  $('#viewBar').innerHTML = renderViewBar({ song: S.song, section, view: S.mainView, nodes: sectionView(S.song, S.si).body,
    clip: own && !S.mapOpen && section.chords.length ? { range: own.sections[S.si], notes: own.notes } : null });
}

/** What a chosen pattern is for: the section, or one of its chords. */
const patternTarget = () => sec().chords[S.patternChord] ?? sec();
function patternState() {
  const section = sec(), at = S.patternChord ?? 0, voicing = voiceSong(S.song)[S.si].body[at];
  return { song: S.song, section, kind: S.patternKind, filter: S.patternFilter, favourites: S.favourites, canAdd: !!host.openPatternsFolder,
    target: S.patternChord, chordNames: section.chords.map(c => chordSymbol(eff(c, section))),
    preview: voicing ? { voicing, context: { chord: eff(section.chords[at], section), key: section.key } } : null };
}
function renderPatternView() {
  $('#chordPop').hidden = true;
  const scrolled = $('#patterns .busy-cols')?.scrollTop ?? 0, typing = document.activeElement?.id === 'patternSearch' ? document.activeElement.selectionStart : null;
  $('#patterns').innerHTML = renderPatterns(patternState());
  $('#patterns .busy-cols').scrollTop = scrolled;
  if (typing != null) { const field = $('#patternSearch'); field.focus(); field.setSelectionRange(typing, typing); }
  $('#status').innerHTML = renderStatus(S.song, S.si, sectionView(S.song, S.si), { anchors: 0, message: statusMessage() });
}
const statusMessage = () => S.play ? t(S.play.mode === 'section' ? 'transport.playingSection' : 'transport.playingSong', { name: secName(sec()) }) : songEnded() ? t('follow.ended') : S.waiting && S.transport?.playing ? t('follow.waiting') : S.message;

function renderMain() {
  if (S.mainView === 'patterns') { renderPatternView(); return; }
  const view = sectionView(S.song, S.si);
  view.homeZ = brightnessToZ(brightness(effectiveChord(tonicChord(sec().key), sec().key, sec().texture), sec().key), sec().key);
  S.viewModel = view;
  const g = geometryFor(view);
  S.geometry = g;
  $('#stageHead').innerHTML = renderStageHead(S.song, S.si, view, { keyScope: S.keyScope });
  $('#textureBox').innerHTML = renderTexture(sec());
  syncViewCtl();
  drawStage();
  const selNode = findNode(view, S.sel);
  const legendKeys = ['anchorClamp', 'height', 'colour', 'drama', 'bass', 'dim', 'home', 'drag'];
  $('#stageLegend').innerHTML = legendKeys.map(k => `<span data-tip="${esc(t('legend.' + k).replace(/<[^>]+>/g, ''))}">${t('legendS.' + k)}</span>`).join('');
  $('#editor').innerHTML = renderEditor(selNode, { empty: !view.body.length, mode: S.edMode });
  placeChordPop(selNode);
  drawRoll();
}
/** Snap and zoom live outside the re-rendered parts, so dragging the slider is never interrupted. */
function syncViewCtl() {
  const z = $('#zoom');
  if (document.activeElement !== z) z.value = S.geometry.ppb;
  $('#snapSel').value = String(S.snap);
}
function redrawZoom() {
  S.geometry = geometryFor(S.viewModel);
  drawStage();
  drawRoll();
}

/** The replacement pop-up under the selected chord (replace mode only). */
function placeChordPop(node) {
  const pop = $('#chordPop');
  const html = S.sel && S.edMode === 'replace' && !S.play ? renderChordPop(node, S.ghostList, S.hoverGhost) : '';
  if (!html) { pop.hidden = true; pop.innerHTML = ''; return; }
  pop.innerHTML = html; pop.hidden = false;
  // Under the floor's front edge at the chord's x: it never covers the chord or its neighbours' crystals.
  const g = S.geometry, svg = $('#stage svg'), wrap = $('#stageScroll');
  const r = svg.getBoundingClientRect(), w = wrap.getBoundingClientRect();
  const front = g.P(node.startBeat + node.beats / 2, FRONT);
  const pw = pop.offsetWidth;
  let x = r.left + front.x - pw / 2;
  x = Math.max(w.left + 6, Math.min(x, w.right - pw - 6));
  pop.style.left = Math.round(x) + 'px';
  pop.style.top = Math.round(r.top + front.y + 26) + 'px';
  pop.style.visibility = r.left + front.x < w.left || r.left + front.x > w.right ? 'hidden' : '';
}

function drawStage() {
  const view = S.viewModel, g = S.geometry;
  const replacing = !!(S.sel && S.edMode === 'replace');
  const showGhosts = S.ghostsOpen && !S.play && !replacing;
  const empty = !view.body.length;
  const hovered = S.hoverGhost != null ? S.ghostList[S.hoverGhost] : null;
  $('#stage').innerHTML = renderStage({
    view, geometry: g, sel: S.sel,
    ghosts: showGhosts ? S.ghostList : null,
    ghostFrom: showGhosts ? (S.sel || (empty ? { part: 'port', idx: -1 } : lastRef(view))) : null,
    mode: S.sel ? S.edMode : 'insert',
    preview: replacing && !S.play ? (hovered ? previewOf(hovered) : S.palPreview) : null,
    playing: S.playing, playBeat: S.playBeat, hoverGhost: S.hoverGhost,
    appendable: !S.ghostsOpen && !S.play,
  });
}

function drawRoll() {
  const view = S.viewModel, g = S.geometry;
  const nodes = stageNodes(view);
  const r = renderRoll({ nodes, g, sel: S.sel, playing: S.playing, playBeat: S.playBeat });
  $('#roll').innerHTML = r.svg;
  $('#rollHead').innerHTML = `<strong>🎹 ${esc(t('roll.title'))}</strong><span class="legend"><i class="lg anchor"></i>${esc(t('roll.legend.anchor'))}<i class="lg step"></i>${esc(t('roll.legend.step'))}<i class="lg leap"></i>${esc(t('roll.legend.leap'))}</span>`;
  $('#status').innerHTML = renderStatus(S.song, S.si, view, { anchors: r.anchors, message: statusMessage() });
}

/** Cheap re-render during playback. */
function renderLive(stepChanged) {
  if (S.view !== 'map') return;
  if (stepChanged) { $('#sectionMap').innerHTML = renderSectionMap(S.song, S.si, S.si, clips()); }
  if (S.mainView === 'patterns') return;
  if (!stepChanged && sec() === S.viewModel?.section && movePlayhead()) return;
  const view = sectionView(S.song, S.si);
  view.homeZ = S.viewModel?.homeZ;
  if (view.section !== S.viewModel?.section) { S.viewModel = view; S.geometry = geometryFor(view); $('#stageHead').innerHTML = renderStageHead(S.song, S.si, view, { keyScope: S.keyScope }); syncViewCtl(); }
  S.viewModel = view;
  drawStage();
  drawRoll();
}

/** Between two chords only the playheads move: the drawing stays, and with it whatever is under the pointer. */
function movePlayhead() {
  const marks = document.querySelectorAll('#stage .playhead, #roll .playhead');
  if (S.playBeat == null) return !marks.length;   // another section is playing: nothing moves here
  if (marks.length < 2) return false;
  $('#stage .playhead').innerHTML = stagePlayhead(S.geometry, S.playBeat);
  $('#roll .playhead').innerHTML = rollPlayhead(S.geometry, S.playBeat);
  return true;
}

/** What the stage needs to draw a candidate in place of the selected chord. */
function previewOf(r) {
  return { z: r.z, tension: r.tension, dramatic: r.dramatic, sus: r.sus, outOfKey: r.analysis.kind !== 'diatonic', tex: r.eff.texLevel ?? 1, name: r.name, roman: r.analysis.label };
}
function previewChord(chord) {
  const s = sec(), e = effectiveChord(chord, s.key, s.texture);
  const ts = tensionOf(e, s.key), an = analyze(e, s.key);
  return { z: brightnessToZ(brightness(e, s.key), s.key), tension: ts, dramatic: isDramatic(e, s.key, e.q, ts), sus: QUALITIES[e.q].family === 'sus',
    outOfKey: !inKey(e, s.key), tex: e.texLevel ?? 1, name: chordSymbol(e), roman: an.label };
}
/** What the marks on suggestion rows mean: one line of glyphs and single words. */
function glyphKey() {
  const sw = (cls, k) => `<span data-tip="${esc(t('gk.' + k + 'Tip'))}"><i class="gk ${cls}"></i>${esc(t('gk.' + k))}</span>`;
  return `<div class="glyph-key">${sw('fill', 'chord')}${sw('open', 'sus')}${sw('drama', 'drama')}${sw('bar', 'fit')}</div>`;
}
function portNotes(el) {
  const v = voiceSong(S.song);
  if (el.dataset.side === 'next') return v[S.si + 1]?.body[0]?.notes || null;
  return v[S.si - 1]?.last?.notes || null;
}
/** The chord the section ends on: where "+ chord" continues from. */
function lastRef(view) {
  const n = view.body[view.body.length - 1];
  return n ? { part: n.part, idx: n.idx } : null;
}
function findNode(view, sel) {
  if (!sel) return null;
  return view.body[sel.idx] || null;
}

function renderSide() {
  document.querySelectorAll('.side-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const el = $('#sidePanel');
  const E = (ch, k = sec().key) => chordSymbol(effectiveChord(ch, k, sec().texture));
  const selNode = findNode(S.viewModel, S.sel);
  const replacing = !!(selNode && S.edMode === 'replace');
  if (S.tab === 'suggest') {
    if (replacing) {
      el.innerHTML = renderSuggestPanel(S.ghostList, { mode: 'replace', title: t('edit.replaceWith', { chord: selNode.name }), sub: t('edit.replaceSub'), current: selNode.name, hoverIdx: S.hoverGhost })
        + renderMorePanel(S.moreList, { open: S.moreOpen, hoverIdx: S.hoverMore, mode: replacing ? 'replace' : 'insert', typed: S.typed || '', typedError: S.typedError })
        + glyphKey();
    } else {
      const c = S.sugCtx;
      const label = c?.prev ? (c.next ? t('sug.between', { prev: E(c.prev), next: E(c.next, c.nextKey) }) : t('sug.after', { chord: E(c.prev) })) : t('sug.start');
      el.innerHTML = renderSuggestPanel(S.ghostList, { mode: 'insert', title: label, sub: c?.prev && c?.next ? t('edit.insertSub') : '', hoverIdx: S.hoverGhost })
        + renderMorePanel(S.moreList, { open: S.moreOpen, hoverIdx: S.hoverMore, mode: replacing ? 'replace' : 'insert', typed: S.typed || '', typedError: S.typedError })
        + glyphKey();
    }
  } else if (S.tab === 'palette') {
    const what = replacing ? t('pal.replace', { chord: selNode.name }) : selNode ? t('pal.insert', { chord: selNode.name }) : t('pal.insertEnd');
    el.innerHTML = `<div class="seg pal-switch"><button class="${S.palView === 'grid' ? 'on' : ''}" data-palview="grid">${esc(t('pal.grid'))}</button><button class="${S.palView === 'circle' ? 'on' : ''}" data-palview="circle">${esc(t('pal.circle'))}</button></div>
      <div class="panel-note pal-what">${esc(what)}</div>`
      + (S.palView === 'grid' ? renderGrid(sec().key, sec().texture, replacing ? 'replace' : 'insert') : renderCircle(sec().key, 300));
  } else {
    el.innerHTML = renderModPanel(S.song, S.si, S.modTarget, S.modPaths, S.hoverPath);
  }
}

function renderSamplerView() {
  $('#sampler').innerHTML = renderSampler(S.cvd);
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

// ---------------------------------------------------------------- events
function bind() {
  // Header.
  $('#genreFam').addEventListener('change', e => {
    const fam = GENRE_FAMILIES.find(f => f.id === e.target.value);
    setGenre(fam.subgenres[0].id);
  });
  $('#genreSub').addEventListener('change', e => setGenre(e.target.value));
  $('#tempo').addEventListener('change', e => { const v = Math.max(40, Math.min(220, +e.target.value || 100)); commit(() => { S.song.tempo = v; }); host.setTempo(v); });
  $('#playSec').addEventListener('click', () => { if (S.play?.mode === 'section') stopPlay(); else { if (S.play) host.stop(); playSection(); } });
  $('#playSong').addEventListener('click', () => { if (S.play?.mode === 'song') stopPlay(); else { if (S.play) host.stop(); playSongFromHere(); } });
  $('#hoverBtn').addEventListener('click', () => { S.hover = !S.hover; host.setPref(HOVER_KEY, S.hover ? '1' : '0'); host.stopAudition(); render(); });
  $('#repeatBtn').addEventListener('click', () => { S.repeat = !S.repeat; if (S.play?.mode === 'song') stopPlay(); else render(); });
  $('#pianoBtn').addEventListener('click', () => { S.piano = !S.piano; render(); });
  $('#followBtn').addEventListener('click', () => { S.follow = !S.follow; S.waiting = false; render(); });
  bindMidiDrag();
  $('#undoBtn').addEventListener('click', doUndo);
  $('#redoBtn').addEventListener('click', doRedo);
  $('#saveBtn').addEventListener('click', saveFile);
  $('#loadBtn').addEventListener('click', () => $('#fileIn').click());
  $('#fileIn').addEventListener('change', loadFile);
  $('#newBtn').addEventListener('click', () => { stopIfPlaying(); commit(() => { S.song = emptySong(S.song.genre); S.si = 0; S.sel = null; S.ghostsOpen = true; S.edMode = 'insert'; }, t('file.newMsg')); });
  $('#demoBtn').addEventListener('click', () => {
    stopIfPlaying();
    const genre = S.song.genre;
    commit(() => { S.song = genreDemo(genre); S.si = 1; S.sel = null; S.ghostsOpen = false; }, t('file.demoMsg', { genre: getGenre(genre).name }));
    host.setTempo(S.song.tempo);
  });
  // "More" menu: closes after a choice and on a click elsewhere.
  const menu = $('#moreMenu');
  menu.addEventListener('click', e => { if (e.target.closest('button:not([data-keepopen])')) menu.removeAttribute('open'); });
  document.addEventListener('click', e => { if (menu.open && !e.composedPath().includes(menu)) menu.removeAttribute('open'); });
  $('#updateBox').addEventListener('click', e => {
    const action = e.target.closest('[data-update]')?.dataset.update;
    if (action === 'check') host.checkForUpdates();
    if (action === 'install') host.installUpdate();
    if (action === 'page') host.openReleases();
  });
  document.querySelectorAll('.view-tab').forEach(b => b.addEventListener('click', () => { S.view = b.dataset.view; host.stop(); S.play = null; render(); }));
  document.querySelectorAll('.side-tab').forEach(b => b.addEventListener('click', () => { S.tab = b.dataset.tab; renderSide(); }));

  // Section map.
  const map = $('#sectionMap');
  map.addEventListener('click', e => {
    const mv = e.target.closest('[data-secmove]'), dup = e.target.closest('[data-secdup]'), del = e.target.closest('[data-secdel]');
    if (mv) { const [i, d] = mv.dataset.secmove.split(':').map(Number); commit(() => { moveSection(S.song, i, i + d); if (S.si === i) S.si = Math.max(0, Math.min(S.song.sections.length - 1, i + d)); }); return; }
    if (dup) { const i = +dup.dataset.secdup; commit(() => { const c = JSON.parse(JSON.stringify(S.song.sections[i])); c.id = c.id + 'd' + Date.now().toString(36); c.arrival = null; S.song.sections.splice(i + 1, 0, c); S.si = i + 1; }); return; }
    if (del) { const i = +del.dataset.secdel; if (S.song.sections.length <= 1) return; commit(() => { S.song.sections.splice(i, 1); S.si = Math.min(S.si, S.song.sections.length - 1); S.sel = null; }); return; }
    if (e.target.closest('[data-clip]')) { S.message = t('midi.how'); render(); return; }
    const card = e.target.closest('[data-sec]');
    if (card) switchSection(+card.dataset.sec);
  });
  map.addEventListener('change', e => {
    if (e.target.id === 'secAdd' && e.target.value) {
      const kind = e.target.value;
      commit(() => {
        const last = S.song.sections[S.song.sections.length - 1];
        const s = makeSection(kind, last ? last.key : sec().key, [], { texture: prof().texture ?? 1 });
        // Where a section goes by its kind: an outro at the end, an intro at the start, the rest after the
        // current section. It can be dragged elsewhere afterwards.
        const at = kind === 'outro' ? S.song.sections.length : kind === 'intro' ? 0 : S.si + 1;
        S.song.sections.splice(at, 0, s);
        S.si = at; S.sel = null; S.ghostsOpen = true;
      });
    }
  });
  // Drag a card to reorder. setData is required for the drag to start in Firefox and Safari. While dragging,
  // a bright line shows where the section will land (before or after the card under the pointer; the
  // "+ Section" area = at the end).
  let dragFrom = null, dropAt = null;
  const clearDrop = () => map.querySelectorAll('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
  map.addEventListener('dragstart', e => {
    const c = e.target.closest('[data-sec]');
    if (!c) return;
    dragFrom = +c.dataset.sec;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'section:' + dragFrom);
    c.classList.add('dragging');
  });
  map.addEventListener('dragover', e => {
    if (dragFrom == null) return;
    const c = e.target.closest('[data-sec]'), end = e.target.closest('.sec-add');
    if (!c && !end) return;
    e.preventDefault();
    clearDrop();
    if (end) { dropAt = S.song.sections.length; map.querySelector(`[data-sec="${S.song.sections.length - 1}"]`)?.classList.add('drop-after'); return; }
    const r = c.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
    dropAt = +c.dataset.sec + (after ? 1 : 0);
    c.classList.add(after ? 'drop-after' : 'drop-before');
  });
  map.addEventListener('dragend', () => { clearDrop(); map.querySelector('.dragging')?.classList.remove('dragging'); dragFrom = null; dropAt = null; });
  map.addEventListener('drop', e => {
    if (dragFrom == null || dropAt == null) return;
    e.preventDefault();
    const from = dragFrom, to = dropAt > from ? dropAt - 1 : dropAt;
    clearDrop(); dragFrom = null; dropAt = null;
    if (to === from) return;
    commit(() => { const active = S.song.sections[S.si]; moveSection(S.song, from, to); S.si = S.song.sections.indexOf(active); });
  });

  // Playing patterns.
  document.addEventListener('click', e => {
    const view = e.target.closest('[data-mainview]');
    if (!view) return;
    S.mainView = view.dataset.mainview; S.sel = null; S.ghostsOpen = S.mainView === 'chords' && !sec().chords.length;
    leaveHover();
    render();
  });
  const pats = $('#patterns');
  pats.addEventListener('click', e => {
    const hit = name => e.target.closest(`[data-${name}]`)?.dataset[name];
    const like = hit('like'), kind = hit('kind'), chip = hit('chip'), swing = hit('swing'), pattern = hit('pattern');
    if (like) {
      if (!S.favourites.delete(like)) S.favourites.add(like);
      host.setPref(LIKED_KEY, JSON.stringify([...S.favourites]));
      render();
    } else if (kind) {
      S.patternKind = kind; S.patternFilter = { ...S.patternFilter, group: null, search: '' };
      render();
      $('#patterns .busy-cols').scrollTop = 0;
    } else if (chip) {
      S.patternFilter = { ...S.patternFilter, [chip]: hit('value') || null };
      render();
    } else if (swing) {
      commit(() => { sec().swing = swing === 'auto' ? null : +swing; });
      auditionPattern(patternTarget().pattern ?? sec().pattern);
    } else if (hit('patternfolder')) host.openPatternsFolder();
    else if (hit('patternfor')) { S.patternChord = hit('patternfor') === 'section' ? null : +hit('patternfor'); render(); }
    else if (hit('patternreset')) commit(() => { patternTarget().pattern = null; });
    else if (pattern) commit(() => { patternTarget().pattern = pattern; });
    else if (hit('patternall')) {
      const { pattern: id, swing: amount } = sec();
      commit(() => { for (const s of S.song.sections) { s.pattern = id; s.swing = amount; } }, t('pat.usedAll', { name: getPattern(id).name }));
    }
  });
  pats.addEventListener('keydown', e => {
    if ((e.key === 'Enter') && e.target.matches('.pattern')) e.target.click();
  });
  pats.addEventListener('input', e => {
    if (e.target.id !== 'patternSearch') return;
    S.patternFilter = { ...S.patternFilter, search: e.target.value.trim() };
    $('#patterns .busy-cols').innerHTML = renderPatternColumns(patternState());
  });
  pats.addEventListener('mouseover', e => {
    const card = e.target.closest('[data-pattern]');
    if (card && !card.contains(e.relatedTarget)) hoverAudition(() => auditionPattern(card.dataset.pattern));
  });
  pats.addEventListener('mouseout', e => {
    const card = e.target.closest('[data-pattern]');
    if (card && !card.contains(e.relatedTarget)) leaveHover();
  });

  // Stage head.
  $('#stageHead').addEventListener('click', e => {
    const rep = e.target.closest('[data-rep]');
    if (e.target.closest('[data-keyscope]')) { S.keyScope = S.keyScope === 'song' ? 'section' : 'song'; renderMain(); return; }
    if (rep) commit(() => { const s = sec(); s.repeats = Math.max(1, Math.min(4, s.repeats + +rep.dataset.rep)); });
  });
  $('#stageHead').addEventListener('change', e => {
    if (e.target.id !== 'keySel') return;
    const k = allKeys()[+e.target.value];
    if (S.keyScope === 'song') transposeSong(k); else setSectionKeyCmd(k);
  });
  $('#zoom').addEventListener('input', e => { S.zoom = +e.target.value; redrawZoom(); });
  $('#fitBtn').addEventListener('click', () => { S.zoom = null; renderMain(); });
  for (const id of ['#sideShow', '#sideHide']) $(id).addEventListener('click', () => { S.sideOpen = !S.sideOpen; host.setPref(SIDE_KEY, S.sideOpen ? '1' : '0'); render(); });
  $('#mapBtn').addEventListener('click', () => { S.mapOpen = !S.mapOpen; host.setPref(MAP_KEY, S.mapOpen ? '1' : '0'); render(); });
  $('#viewBar').addEventListener('click', e => {
    if (e.target.closest('[data-clip]')) { S.message = t('midi.how'); render(); }
  });
  $('#textureBox').addEventListener('click', e => { const tex = e.target.closest('[data-sectex]'); if (tex) commit(() => { sec().texture = +tex.dataset.sectex; }); });
  $('#snapSel').addEventListener('change', e => { S.snap = +e.target.value; });

  // Stage.
  const stage = $('#stage');
  stage.addEventListener('click', e => {
    if (dragging || moveJustEnded) return;
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'chord') selectChord(a.dataset.part, a.dataset.idx);
    else if (act === 'ghost') applyGhost(+a.dataset.i);
    else if (act === 'append') openAppend();
    else if (act === 'bg') { if (S.ghostsOpen || S.sel) closeGhosts(); }
    else if (act === 'portplay') { const n = portNotes(a); if (n) host.audition(n); }
    else if (act === 'port') { const d = a.dataset.side === 'prev' ? -1 : 1; const i = S.si + d; if (i >= 0 && i < S.song.sections.length) switchSection(i); }
  });
  stage.addEventListener('mouseover', e => {
    const g = e.target.closest('[data-act="ghost"]');
    if (g) {
      // Only on entering a ghost: moving inside it must not restart the sound.
      const i = +g.dataset.i;
      if (S.hoverGhost === i) return;
      S.hoverGhost = i; drawStage(); renderSide();
      hoverChord(S.ghostList[i].voicing.notes);
      return;
    }
    const pg = e.target.closest('[data-act="portplay"]');
    if (pg && !pg.contains(e.relatedTarget)) { const n = portNotes(pg); if (n) hoverChord(n); return; }
    const c = e.target.closest('[data-act="chord"]');
    if (c && !S.ghostsOpen) hoverAudition(() => {
      const v = voiceSong(S.song)[S.si];
      const p = c.dataset.part, idx = +c.dataset.idx;
      const vo = v.body[idx];
      if (vo) host.audition(vo.notes, { quiet: true, dur: 1 });
    });
  });
  stage.addEventListener('mouseout', e => {
    const g = e.target.closest('[data-act="ghost"]');
    if (g && !e.relatedTarget?.closest?.(`[data-act="ghost"][data-i="${g.dataset.i}"]`)) { leaveHover(); S.hoverGhost = null; drawStage(); renderSide(); }
    else if (e.target.closest('[data-act="chord"]')) cancelHover();
  });

  // Resize by dragging the right edge of a tile.
  let dragging = null;
  stage.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-act="resize"]');
    if (!h) return;
    e.preventDefault();
    const part = h.dataset.part === 'body' ? 'body' : +h.dataset.part, idx = +h.dataset.idx;
    const c = partList(sec(), part)[idx];
    dragging = { part, idx, x0: e.clientX, b0: c.beats, snapshot: JSON.stringify(S.song), moved: false };
    S.sel = { part, idx };
    S.pointerBusy = true;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - dragging.x0;
    const raw = dragging.b0 + dx / S.geometry.ppb;
    const nb = Math.max(1, Math.min(16, Math.round(raw / S.snap) * S.snap || S.snap));
    const c = partList(sec(), dragging.part)[dragging.idx];
    if (c.beats !== nb) { c.beats = nb; dragging.moved = true; S.ghostsOpen = false; renderMain(); }
  });
  const endResize = keep => {
    if (!dragging) return;
    const d = dragging;
    S.pointerBusy = false;
    setTimeout(() => { dragging = null; }, 0);   // after the click that follows the release
    if (!d.moved) return;
    const after = S.song;
    S.song = JSON.parse(d.snapshot);
    if (keep) commit(() => { S.song = after; }); else render();
  };
  stage.addEventListener('pointerup', () => endResize(true));
  stage.addEventListener('pointercancel', () => endResize(false));

  // Move a chord: grab its crystal or tile and drop it between two other chords (Alt/Option = copy, as in Live).
  // The crystal follows the pointer and a marker shows where it will land; the chords keep their lengths.
  let move = null, moveJustEnded = false;
  const mark = document.createElement('div'); mark.id = 'moveMark'; mark.hidden = true; document.body.appendChild(mark);
  const label = document.createElement('div'); label.id = 'moveLabel'; label.hidden = true; document.body.appendChild(label);
  const gemCenters = () => [...stage.querySelectorAll('.gem[data-act="chord"]')]
    .map(el => { const r = el.getBoundingClientRect(); return { idx: +el.dataset.idx, x: r.left + r.width / 2 }; })
    .sort((a, b) => a.idx - b.idx);
  const carry = (from, dx, dy) => {
    const scale = $('#stage svg').getScreenCTM()?.a || 1;
    for (const el of stage.querySelectorAll(`.gem[data-idx="${from}"], .lbl[data-idx="${from}"]`)) {
      el.classList.toggle('carried', dx != null);
      el.style.transform = dx == null ? '' : `translate(${dx / scale}px, ${dy / scale}px)`;
    }
  };
  const slotAt = (x, cs) => cs.filter(c => c.x < x).length;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || dragging) return;
    const c = e.target.closest('[data-act="chord"]');
    if (!c || c.closest('.ghost')) return;
    e.preventDefault();   // no text selection or native drag; the click still selects the chord
    S.pointerBusy = true;
    move = { from: +c.dataset.idx, x0: e.clientX, y0: e.clientY, started: false, id: e.pointerId };
  });
  // Move and release are followed on the whole document, so leaving the stage mid-drag loses nothing.
  document.addEventListener('pointermove', e => {
    if (!move) return;
    if (!move.started) {
      if (Math.hypot(e.clientX - move.x0, e.clientY - move.y0) < 6) return;
      move.started = true; move.cs = gemCenters();
      document.body.classList.add('chord-moving');
      leaveHover();
    }
    const cs = move.cs, k = slotAt(e.clientX, cs), copy = e.altKey;
    move.to = k; move.copy = copy;
    const noop = !copy && (k === move.from || k === move.from + 1);
    const sr = $('#stage svg').getBoundingClientRect();
    const xm = k === 0 ? cs[0].x - 28 : k >= cs.length ? cs[cs.length - 1].x + 28 : (cs[k - 1].x + cs[k].x) / 2;
    Object.assign(mark.style, { left: Math.round(xm - 1) + 'px', top: Math.round(sr.top + 30) + 'px', height: Math.round(sr.height - 60) + 'px' });
    mark.hidden = noop;
    carry(move.from, e.clientX - move.x0, e.clientY - move.y0);
    const name = S.viewModel.body[move.from]?.name || '';
    label.textContent = noop ? name : t(copy ? 'move.copy' : 'move.to', { chord: name, n: !copy && k > move.from ? k : k + 1 });
    Object.assign(label.style, { left: e.clientX + 14 + 'px', top: e.clientY + 14 + 'px' });
    label.hidden = false;
  });
  const endMove = commitIt => {
    if (!move) return;
    const m = move; move = null;
    S.pointerBusy = false;
    mark.hidden = true; label.hidden = true; document.body.classList.remove('chord-moving');
    if (!m.started) return;
    carry(m.from, null);
    moveJustEnded = true; setTimeout(() => { moveJustEnded = false; }, 0);
    if (!commitIt || m.to == null) return;
    const s = sec(), from = m.from, k = m.to;
    if (m.copy) {
      const c = s.chords[from];
      if (totalBeats(s) + c.beats > MAX_SECTION_BEATS) { S.message = t('sec.full'); render(); return; }
      commit(() => { s.chords.splice(k, 0, { ...JSON.parse(JSON.stringify(c)), id: newChordId() }); S.sel = { part: 'body', idx: k }; }, t('move.copied', { chord: S.viewModel.body[from].name }));
      return;
    }
    if (k === from || k === from + 1) return;
    const to = k > from ? k - 1 : k;
    commit(() => { moveChord(s, from, to); S.sel = { part: 'body', idx: to }; }, t('move.moved', { chord: S.viewModel.body[from].name, n: to + 1 }));
  };
  document.addEventListener('pointerup', () => endMove(true));
  document.addEventListener('pointercancel', () => endMove(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && move?.started) endMove(false); });

  // Editor.
  $('#editor').addEventListener('click', e => {
    const len = e.target.closest('[data-len]'), tex = e.target.closest('[data-tex]');
    if (len) setLength(+len.dataset.len);
    else if (tex) commit(() => { const c = partList(sec(), S.sel.part)[S.sel.idx]; c.tex = tex.dataset.tex === 'inherit' ? null : +tex.dataset.tex; });
    else if (e.target.closest('[data-edmode]')) setEdMode(e.target.closest('[data-edmode]').dataset.edmode);
    else if (e.target.closest('[data-act-delete]')) deleteSelected();
  });
  $('#stageScroll').addEventListener('scroll', () => { if (S.sel) placeChordPop(findNode(S.viewModel, S.sel)); }, { passive: true });
  window.addEventListener('resize', () => { if (S.sel) placeChordPop(findNode(S.viewModel, S.sel)); });
  const ed = $('#chordPop');
  ed.addEventListener('click', e => { const a = e.target.closest('[data-alt]'); if (a) applyGhost(+a.dataset.alt); });
  ed.addEventListener('mouseover', e => {
    const a = e.target.closest('[data-alt]');
    if (!a) return;
    const i = +a.dataset.alt;
    if (S.hoverGhost === i) return;
    S.hoverGhost = i; drawStage(); markHover();
    hoverChord(S.ghostList[i].voicing.notes);
  });
  ed.addEventListener('mouseout', e => {
    const a = e.target.closest('[data-alt]');
    if (a && !a.contains(e.relatedTarget)) { leaveHover(); S.hoverGhost = null; drawStage(); markHover(); }
  });
  $('#editor').addEventListener('change', e => {
    if (e.target.id !== 'chordTex' || !S.sel) return;
    const v = e.target.value;
    commit(() => { const c = partList(sec(), S.sel.part)[S.sel.idx]; c.tex = v === 'inherit' ? null : +v; });
  });

  // Piano roll.
  $('#roll').addEventListener('click', e => { const a = e.target.closest('[data-act="chord"]'); if (a) selectChord(a.dataset.part, a.dataset.idx); });
  const ss = $('#stageScroll'), rs = $('#rollScroll');
  ss.addEventListener('scroll', () => { rs.scrollLeft = ss.scrollLeft; });
  rs.addEventListener('scroll', () => { ss.scrollLeft = rs.scrollLeft; });

  // Side panel.
  const side = $('#sidePanel');
  // Any chord typed by name: replaces the selected chord or goes in where a suggestion would.
  side.addEventListener('submit', e => {
    if (!e.target.matches('[data-chordtype]')) return;
    e.preventDefault();
    const v = e.target.querySelector('input').value.trim();
    const chord = v ? parseChord(v) : null;
    if (!chord) { S.typed = v; S.typedError = !!v; renderSide(); $('#chordType')?.focus(); return; }
    S.typed = ''; S.typedError = false;
    const c = { ...chord, beats: prof().beatsPerChord || 4, tex: 0 };   // as written, whatever the section's texture
    if (S.sel && S.edMode === 'replace') replaceSelected(c); else insertSuggestion({ chord: c });
  });
  side.addEventListener('input', e => { if (e.target.id === 'chordType') { S.typed = e.target.value; if (S.typedError) { S.typedError = false; e.target.classList.remove('err'); } } });
  side.addEventListener('click', e => {
    if (e.target.closest('[data-moretoggle]')) { S.moreOpen = !S.moreOpen; renderSide(); return; }
    const mp = e.target.closest('[data-moreplay]');
    if (mp) { const r = S.moreList[+mp.dataset.moreplay]; if (r) auditionInContext(S.ghostCtx?.prevVoicing, r.voicing, S.ghostCtx?.nextVoicing); return; }
    const more = e.target.closest('[data-more]');
    if (more) { const r = S.moreList[+more.dataset.more]; if (r) { S.hoverMore = null; if (S.sel && S.edMode === 'replace') replaceSelected(r.chord); else insertSuggestion(r); } return; }
    const play = e.target.closest('[data-sugplay]');
    if (S.tab === 'suggest' && play) { playGhostInContext(+play.dataset.sugplay); return; }
    const ins = e.target.closest('[data-sugins]') || e.target.closest('[data-sug]');
    if (S.tab === 'suggest' && ins) { applyGhost(+(ins.dataset.sugins ?? ins.dataset.sug)); return; }
    const pv = e.target.closest('[data-palview]'), pc = e.target.closest('[data-pal]'), cc = e.target.closest('[data-circle]');
    if (pv) { S.palView = pv.dataset.palview; renderSide(); return; }
    if (pc || cc) {
      const chord = pc ? gridChord(sec().key, pc.dataset.pal) : circleChord(cc.dataset.circle.split(':')[0], +cc.dataset.circle.split(':')[1], sec().key);
      if (S.sel && S.edMode === 'replace') replaceSelected(chord); else insertWritten(chord);
      return;
    }
    const mk = e.target.closest('[data-modkey]');
    if (mk) { pickModKey(allKeys()[+mk.dataset.modkey]); return; }
    const pp = e.target.closest('[data-pathplay]');
    if (pp) { playSeam(+pp.dataset.pathplay); return; }
    const pa = e.target.closest('[data-pathapply]');
    if (pa) { applyPath(+pa.dataset.pathapply); return; }
    if (e.target.closest('[data-modremove]')) removeModulation();
  });
  side.addEventListener('mouseover', e => {
    const mc = e.target.closest('[data-more]');
    if (mc) {
      const i = +mc.dataset.more;
      if (S.hoverMore === i) return;
      S.hoverMore = i;
      const r = S.moreList[i];
      if (S.sel && S.edMode === 'replace') { S.palPreview = previewOf(r); drawStage(); }
      hoverChord(r.voicing.notes);
      return;
    }
    const sg = e.target.closest('[data-sug]');
    if (S.tab === 'suggest' && sg) {
      const i = +sg.dataset.sug;
      if (S.hoverGhost === i) return;
      S.hoverGhost = i; drawStage(); markHover();
      if (!e.target.closest('[data-sugplay]')) hoverChord(S.ghostList[i].voicing.notes);
      return;
    }
    const cell = e.target.closest('[data-pal]') || e.target.closest('[data-circle]');
    if (cell) {
      const id = cell.dataset.pal || cell.dataset.circle;
      if (S.hoverCell === id) return;
      S.hoverCell = id;
      const chord = cell.dataset.pal ? gridChord(sec().key, cell.dataset.pal) : circleChord(cell.dataset.circle.split(':')[0], +cell.dataset.circle.split(':')[1], sec().key);
      if (S.sel && S.edMode === 'replace') { S.palPreview = previewChord(chord); drawStage(); }
      const ctx = contextAfter(S.sel);
      const e2 = effectiveChord(chord, sec().key, sec().texture);
      import('../engine/voicing.js').then(({ voiceBetween }) => hoverChord(voiceBetween(e2, e2.texLevel, ctx.prevVoicing, null, prof().register).notes));
    }
    // Modulation paths: no sound on hover; each card has its own "Listen" button.
  });
  side.addEventListener('mouseout', e => {
    const mc = e.target.closest('[data-more]');
    if (mc && !mc.contains(e.relatedTarget)) { leaveHover(); S.hoverMore = null; if (S.palPreview) { S.palPreview = null; drawStage(); } }
    const sg = e.target.closest('[data-sug]');
    if (sg && !sg.contains(e.relatedTarget)) { leaveHover(); if (S.hoverGhost != null) { S.hoverGhost = null; drawStage(); markHover(); } }
    const cell = e.target.closest('[data-pal]') || e.target.closest('[data-circle]');
    if (cell && !cell.contains(e.relatedTarget)) { leaveHover(); S.hoverCell = null; if (S.palPreview) { S.palPreview = null; drawStage(); } }
  });

  // Sampler.
  $('#sampler').addEventListener('input', e => {
    const role = e.target.dataset.color;
    if (role) { setColors({ ...colorsOverride(), [role]: e.target.value }); renderSamplerView(); }
  });
  $('#sampler').addEventListener('change', e => { if (e.target.dataset.color) keepColors(); if (e.target.id === 'cvdSel') { S.cvd = e.target.value; applyCvd(); renderSamplerView(); } });
  $('#sampler').addEventListener('click', e => {
    if (e.target.closest('[data-resetcolors]')) { setColors({}); keepColors(); renderSamplerView(); }
    const v = e.target.closest('.view-tab'); if (v) { S.view = v.dataset.view; render(); }
  });
  $('#cvdMain').addEventListener('change', e => { S.cvd = e.target.value; applyCvd(); });
  $('#themeSel').addEventListener('change', e => { applyTheme(e.target.value); S.geometry = null; render(); });

  // Drag a chord (palette, suggestions, replacements, more options) onto the stage: dropped on a chord it
  // replaces that chord (length kept); dropped on the floor or on "+ chord" it is added at the end.
  let dragChord = null;
  const chordOfSource = el => {
    if (el.dataset.pal) return gridChord(sec().key, el.dataset.pal);
    if (el.dataset.more != null) return S.moreList[+el.dataset.more]?.chord;
    if (el.dataset.alt != null || el.dataset.sug != null) return S.ghostList[+(el.dataset.alt ?? el.dataset.sug)]?.chord;
    return null;
  };
  document.addEventListener('dragstart', e => {
    const src = e.target.closest?.('[data-pal], [data-more], [data-alt], [data-sug]');
    if (!src) return;
    dragChord = chordOfSource(src);
    if (!dragChord) return;
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', chordSymbol(dragChord));
    leaveHover();
    document.body.classList.add('chord-dragging');
  });
  document.addEventListener('dragend', () => { dragChord = null; document.body.classList.remove('chord-dragging'); markDrop(null); });
  const markDrop = el => {
    document.querySelectorAll('#stage .drop-target').forEach(x => x.classList.remove('drop-target'));
    if (el && el.dataset.part != null) document.querySelectorAll(`#stage [data-act="chord"][data-part="${el.dataset.part}"][data-idx="${el.dataset.idx}"]`).forEach(x => x.classList.add('drop-target'));
  };
  stage.addEventListener('dragover', e => {
    if (!dragChord) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    markDrop(e.target.closest('[data-act="chord"]'));
  });
  stage.addEventListener('drop', e => {
    if (!dragChord) return;
    e.preventDefault();
    const chord = dragChord, target = e.target.closest('[data-act="chord"]');
    dragChord = null; markDrop(null); document.body.classList.remove('chord-dragging');
    if (target) {
      S.sel = { part: target.dataset.part === 'body' ? 'body' : +target.dataset.part, idx: +target.dataset.idx };
      S.edMode = 'replace'; S.ghostsOpen = true;
      replaceSelected(chord);
    } else { S.sel = null; S.edMode = 'insert'; insertWritten(chord); }
  });

  // The host also receives the space bar, so a button that kept the focus would be pressed by it.
  if (host.isPlugin) for (const type of ['click', 'change']) document.addEventListener(type, () => {
    if (document.activeElement?.matches('button, summary, select')) document.activeElement.blur();
  });

  // Keyboard.
  document.addEventListener('keydown', e => {
    if (e.target.matches('input, select, textarea')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
    if (e.key === 'Escape') { closeGhosts(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { e.preventDefault(); deleteSelected(); return; }
    // In a plugin the space bar belongs to the host's transport.
    if (e.key === ' ' && !host.isPlugin) { e.preventDefault(); if (S.play) stopPlay(); else playSection(); return; }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && S.sel) {
      const list = partList(sec(), S.sel.part);
      const ni = S.sel.idx + (e.key === 'ArrowRight' ? 1 : -1);
      if (ni >= 0 && ni < list.length) selectChord(S.sel.part, ni);
    }
  });
  window.addEventListener('resize', () => { if (S.view === 'map') renderMain(); });
}

/** Clips on the section map. The native drag takes over the pointer, so the page sees no pointerup after it. */
function bindMidiDrag() {
  let from = null;
  document.addEventListener('pointerdown', e => {
    const clip = e.target.closest('[data-clip]');
    from = clip && { x: e.clientX, y: e.clientY, scope: clip.dataset.clip };
  });
  // Without this the card around the clip would start its own drag, the one that reorders sections.
  document.addEventListener('mousedown', e => { if (e.target.closest('[data-clip]')) e.preventDefault(); });
  document.addEventListener('pointermove', e => {
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5) return;
    const { scope } = from;
    from = null;
    host.dragMidi(scope === 'song' ? null : +scope);
  });
  document.addEventListener('pointerup', () => { from = null; });
}

function setGenre(id) {
  const g = getGenre(id);
  commit(() => { S.song.genre = g.id; S.song.tempo = g.profile.tempo; }, g.name);
  host.setTempo(S.song.tempo);
}

// ---------------------------------------------------------------- modulation UI
function pickModKey(k) {
  S.modTarget = k;
  const prev = S.song.sections[S.si - 1];
  if (!prev) { setSectionKeyCmd(k); return; }
  const v = voiceSong(S.song);
  // Paths are computed against the old section as it is without a previous bridge.
  const base = cloneSong(S.song);
  const bi = clearBridge(base, S.si);
  const vb = voiceSong(base);
  S.modBase = base; S.modBaseSi = bi;
  S.modPaths = modulationPaths({ from: prev.key, to: k, lastVoicing: vb[bi - 1].last, beats: Math.min(4, prof().beatsPerChord || 4) });
  S.hoverPath = null;
  renderSide();
}
function playSeam(i) {
  const p = S.modPaths?.[i];
  if (!p?.available) return;
  const ev = S.modBase ? seamPreview(S.modBase, S.modBaseSi, S.modTarget, p) : seamPreview(S.song, S.si, S.modTarget, p);
  playSteps(ev.map(e => ({ notes: e.voicing.notes, beats: Math.min(e.beats, 3) })), S.song.tempo);
}
function applyPath(i) {
  const p = S.modPaths[i];
  commit(() => { S.si = applyModulation(S.song, S.si, S.modTarget, p); S.sel = null; S.ghostsOpen = false; }, t('mod.applied', { to: keyName(S.modTarget), path: t('mod.path.' + p.id) }));
  S.modPaths = null; S.modTarget = null;
  render();
}
function removeModulation() {
  const s = sec();
  if (!s.arrival) return;
  commit(() => {
    S.si = clearBridge(S.song, S.si);
    setSectionKey(s, s.arrival.from, { transposeChords: true });
    s.arrival = null;
  });
}

// ---------------------------------------------------------------- colour-vision simulation (Machado et al. 2009, severity 1.0)
const CVD = {
  protan: '0.152286 1.052583 -0.204868 0 0  0.114503 0.786281 0.099216 0 0  -0.003882 -0.048116 1.051998 0 0  0 0 0 1 0',
  deutan: '0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0',
  tritan: '1.255528 -0.076749 -0.178779 0 0  -0.078411 0.930809 0.147602 0 0  0.004733 0.691367 0.303900 0 0  0 0 0 1 0',
  achro: '0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0',
};
function installCvdFilters() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute';
  svg.innerHTML = Object.entries(CVD).map(([k, m]) => `<filter id="cvd-${k}" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="${m}"/></filter>`).join('');
  document.body.appendChild(svg);
}
function applyCvd() {
  const f = S.cvd === 'none' ? '' : `url(#cvd-${S.cvd})`;
  $('#app').style.filter = f; $('#sampler').style.filter = f;
  $('#cvdMain').value = S.cvd;
}

// ---------------------------------------------------------------- files
async function saveFile() {
  const name = (S.song.title || 'song').replace(/[^\w-]+/g, '_') + '.bullfinch.json';
  if (await host.saveFile(name, toJSON(S.song))) { S.message = t('file.saved', { file: name }); render(); }
}
function loadFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  file.text().then(txt => {
    try { const song = fromJSON(txt); commit(() => { S.song = song; S.si = 0; S.sel = null; }); setColors(storedColors(song)); S.message = t('file.loaded'); render(); }
    catch (err) { S.message = t('file.error', { msg: err.message }); render(); }
  });
  e.target.value = '';
}

// ---------------------------------------------------------------- boot
function readSong(json) {
  if (!json) return null;
  try { return fromJSON(json); } catch { return null; }
}
function usePlayback({ mode, section, follow, waiting, repeat, piano }) {
  S.waiting = !!waiting;
  S.playMode = mode; S.playTarget = section; S.follow = follow; S.repeat = repeat; S.piano = piano;
  S.si = Math.max(0, Math.min(section, S.song.sections.length - 1));
}
function showUpdate(state) {
  const box = $('#updateBox');
  box.hidden = false;
  box.innerHTML = renderUpdate(state);
}
export async function boot() {
  const initial = await host.init();
  const { problems } = addUserPatterns(initial.userPatterns ?? []);   // before the song, which may use them
  installTooltips();
  installCvdFilters();
  const params = new URLSearchParams(location.search);
  let song = null;
  if (!params.has('fresh')) { song = readSong(initial.state); }
  if (params.get('state') === 'empty') song = emptySong();
  if (params.get('state') === 'demo') song = demoSong();
  if (params.get('demo')) song = genreDemo(params.get('demo'));
  S.song = song || demoSong();
  applyTheme(params.get('theme') || host.getPref(THEME_KEY) || DEFAULT_THEME, { save: params.has('theme') });
  S.hover = host.getPref(HOVER_KEY) !== '0';
  try { S.favourites = new Set(JSON.parse(host.getPref(LIKED_KEY)) ?? []); } catch { S.favourites = new Set(); }
  S.mapOpen = host.getPref(MAP_KEY) === '1';
  S.sideOpen = host.getPref(SIDE_KEY) !== '0';
  S.si = Math.min(+(params.get('sec') ?? (song ? 0 : 1)), S.song.sections.length - 1);
  if (params.has('sel')) { const [p, i] = params.get('sel').split(':'); S.sel = { part: p === 'body' ? 'body' : +p, idx: +i }; S.ghostsOpen = true; }
  if (params.get('mode')) S.edMode = params.get('mode');
  if (!sec().chords.length) S.ghostsOpen = true;
  if (params.get('view')) S.view = params.get('view');
  if (params.get('tab')) S.tab = params.get('tab');
  if (params.get('cvd')) S.cvd = params.get('cvd');
  if (song && initial.playback) usePlayback(initial.playback);
  if (initial.isNew) { S.waiting = true; S.follow = false; }
  if (initial.isLastSong && song) S.message = t('file.lastSong');
  if (problems.length) S.message = t('pat.loadProblems', { n: problems.length, first: problems[0] });
  bind();
  persist({ edited: false });
  render();
  host.onTransport(onTransport);
  if (initial.update) showUpdate(initial.update);
  host.onUpdate?.(showUpdate);
  host.onStateLoaded(({ state, playback }) => {
    const loaded = readSong(state);
    if (!loaded) return;
    stopIfPlaying();
    undo.length = redo.length = 0;
    S.song = loaded; S.sel = null; S.ghostsOpen = false;
    usePlayback(playback);
    setColors(storedColors());
    persist({ edited: false });
    render();
  });
  applyCvd();
  // URL parameters for screenshots and tests, e.g. ?mod=Cm&path=iiV.
  if (params.get('mod')) {
    const k = allKeys().find(x => keyName(x) === params.get('mod'));
    if (k) { S.tab = 'modulate'; pickModKey(k); const i = S.modPaths?.findIndex(p => p.id === params.get('path')); if (i >= 0 && params.get('apply')) applyPath(i); else render(); }
  }
  if (params.has('show')) switchSection(+params.get('show'));
  if (params.has('menu')) $('#moreMenu').open = true;
  if (params.has('more')) { S.moreOpen = true; render(); }
  if (params.has('addsec')) { const el = $('#secAdd'); el.value = params.get('addsec'); el.dispatchEvent(new Event('change', { bubbles: true })); }
  if (params.has('hover')) { S.hoverGhost = +params.get('hover'); render(); }
  if (params.has('append')) openAppend();
  if (params.has('tab2')) { S.tab = params.get('tab2'); if (params.get('pal')) S.palView = params.get('pal'); renderSide(); }
  window.__bullfinch = { S, render, host };
  if (params.has('selftest')) import('../test/smoke.js').then(m => m.run(window.__bullfinch));
}
