// Starts the window: buttons of the header, keys, and what the host sends.

import { LANGUAGES, language, pickLanguage, setLanguage, t } from '../i18n/strings.js';
import { genreName } from './names.js';
import { setColors } from './colors.js';
import { renderUpdate } from './panels.js';
import { DEFAULT_THEME, themeId } from './theme.js';
import { installTooltips } from './tooltip.js';
import { genreDemo } from '../engine/demo.js';
import { GENRE_FAMILIES, getGenre } from '../engine/genres.js';
import { allKeys, keyName } from '../engine/keys.js';
import { addUserPatterns } from '../engine/patterns.js';
import { demoSong, emptySong, fromJSON, partList } from '../engine/song.js';
import { applyCvd, installCvdFilters } from './color-vision.js';
import { acceptPlayed, applyPath, closeGhosts, dropPlayed, deleteSelected, loadFile, openAppend, pickModKey, saveFile, selectChord, setGenre, switchSection } from './commands.js';
import { applyTheme, colorsOverride, commit, doRedo, doUndo, keepColors, persist, storedColors } from './edits.js';
import { KEYS_KEY, bindKeys, useKeyboardSettings } from './keys.js';
import { bindMidiDrag, bindSectionMap } from './map-events.js';
import { bindPatterns } from './pattern-events.js';
import { onTransport, playSection, playSongFromHere, stopIfPlaying, stopPlay } from './playback.js';
import { bindSidePanel } from './side-events.js';
import { bindNoteDrag } from './note-drag.js';
import { bindStageDrag } from './stage-drag.js';
import { bindStage } from './stage-events.js';
import { $, DEMO, HOVER_KEY, LANG_KEY, LIKED_KEY, MAP_KEY, S, SIDE_KEY, SOUND_KEY, THEME_KEY, host, redo, sec, undo, editionSong } from './state.js';
import { bindTransition } from './transition.js';
import { render, renderMain, renderSamplerView, renderSide } from './view.js';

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
  $('#soundSel').addEventListener('change', e => {
    S.piano = e.target.value !== 'midi';
    if (S.piano) S.sound = e.target.value;
    if (!host.isPlugin) { host.setPref(SOUND_KEY, S.sound); host.context(); }   // starts fetching it
    render();
  });
  $('#followBtn').addEventListener('click', () => { S.follow = !S.follow; S.waiting = false; render(); });
  bindMidiDrag();
  $('#undoBtn').addEventListener('click', doUndo);
  $('#redoBtn').addEventListener('click', doRedo);
  $('#saveBtn').addEventListener('click', saveFile);
  $('#loadBtn').addEventListener('click', () => $('#fileIn').click());
  $('#fileIn').addEventListener('change', loadFile);
  $('#newBtn').addEventListener('click', () => { stopIfPlaying(); commit(() => { S.song = emptySong(S.song.genre, sec().key); S.si = 0; S.sel = null; S.ghostsOpen = true; S.edMode = 'insert'; }, t('file.newMsg')); });
  $('#demoBtn').addEventListener('click', () => {
    stopIfPlaying();
    const genre = S.song.genre;
    commit(() => { S.song = editionSong(genreDemo(genre)); S.si = DEMO ? 0 : 1; S.sel = null; S.ghostsOpen = false; }, t('file.demoMsg', { genre: genreName(getGenre(genre)) }));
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
  document.querySelectorAll('.side-tab').forEach(b => b.addEventListener('click', () => { S.tab = b.dataset.tab; render(); }));
  bindSectionMap();
  bindPatterns();
  bindStage();
  bindStageDrag();
  bindNoteDrag();
  bindSidePanel();
  bindTransition();
  bindKeys({ render });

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
  $('#supportBtn').addEventListener('click', () => { host.openSupport?.(); $('#moreMenu').open = false; });
  $('#langSel').addEventListener('change', e => {
    host.setPref(LANG_KEY, setLanguage(e.target.value));
    applyTheme(themeId(), { save: false });   // the theme names
    S.geometry = null; render();
  });

  // The host also receives the space bar, so a button that kept the focus would be pressed by it.
  // A list keeps it until something is chosen: on Windows the click that opens a list would close it again.
  if (host.isPlugin) for (const [type, which] of [['click', 'button, summary'], ['change', 'button, summary, select']]) document.addEventListener(type, () => {
    if (document.activeElement?.matches(which)) document.activeElement.blur();
  });

  // The browser's own menu offers to reload the page, which means nothing in a plugin.
  if (host.isPlugin) document.addEventListener('contextmenu', e => { if (!e.target.matches('input, textarea')) e.preventDefault(); });

  // Keyboard.
  document.addEventListener('keydown', e => {
    // A list left without a new choice still has the focus: the space bar is the host's, and does not open it.
    if (host.isPlugin && e.key === ' ' && e.target.matches('select')) { e.preventDefault(); e.target.blur(); return; }
    if (e.target.matches('input, select, textarea')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
    // A chord played on the keyboard, waiting in place of the selected one (or offered as the next): Enter keeps it,
    // Esc drops it and leaves the selected chord as it was; a second Esc closes as always.
    if (e.key === 'Enter' && !e.repeat && acceptPlayed()) { e.preventDefault(); return; }
    if (e.key === 'Escape') { if (!dropPlayed()) closeGhosts(); return; }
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

/** The language menu, once there is more than one language to choose. */
function showLanguages() {
  const codes = Object.keys(LANGUAGES), sel = $('#langSel');
  $('#langRow').hidden = codes.length < 2;
  sel.replaceChildren(...codes.map(c => new Option(LANGUAGES[c].name, c, false, c === language())));
}

function readSong(json) {
  if (!json) return null;
  try { return fromJSON(json); } catch { return null; }
}

function usePlayback({ mode, section, follow, waiting, repeat, piano, sound }) {
  S.waiting = !!waiting;
  S.playMode = mode; S.playTarget = section; S.follow = follow; S.repeat = repeat; S.piano = piano; S.sound = sound ?? 'piano';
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
  setLanguage(params.get('lang') || host.getPref(LANG_KEY) || pickLanguage(globalThis.navigator?.languages ?? []));
  showLanguages();
  let song = null;
  if (!params.has('fresh')) { song = readSong(initial.state); }
  if (params.get('state') === 'empty') song = emptySong();
  if (params.get('state') === 'demo') song = demoSong();
  if (params.get('demo')) song = genreDemo(params.get('demo'));
  S.song = editionSong(song || demoSong());
  document.documentElement.dataset.edition = DEMO ? 'demo' : 'full';
  applyTheme(params.get('theme') || host.getPref(THEME_KEY) || DEFAULT_THEME, { save: params.has('theme') });
  S.hover = host.getPref(HOVER_KEY) !== '0';
  try { S.favourites = new Set(JSON.parse(host.getPref(LIKED_KEY)) ?? []); } catch { S.favourites = new Set(); }
  if (!host.isPlugin && host.getPref(SOUND_KEY) === 'warm-keys') S.sound = 'warm-keys';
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
  if (host.isPlugin) useKeyboardSettings(initial.keyboard);
  else { try { useKeyboardSettings(JSON.parse(host.getPref(KEYS_KEY))); } catch { /* the defaults */ } }
  if (initial.isNew) { S.waiting = true; S.follow = false; }
  if (initial.isLastSong && song) S.message = t('file.lastSong');
  if (problems.length) S.message = t('pat.loadProblems', { n: problems.length, first: problems[0] });
  bind();
  persist({ edited: false });
  render();
  host.onTransport(onTransport);
  if (initial.update) showUpdate(initial.update);
  host.onUpdate?.(showUpdate);
  host.onStateLoaded(({ state, playback, keyboard }) => {
    const loaded = readSong(state);
    if (!loaded) return;
    useKeyboardSettings(keyboard);
    stopIfPlaying();
    undo.length = redo.length = 0;
    S.trans = null;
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
