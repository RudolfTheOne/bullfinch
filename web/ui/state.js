// What the window shows and works on. Everything here is read by all its parts; the song is changed in edits.js.

import { createHost } from '../audio/host.js';
import { genreProfile, partList } from '../engine/song.js';

export const LANG_KEY = 'language', THEME_KEY = 'theme', HOVER_KEY = 'hover', MAP_KEY = 'map', SIDE_KEY = 'side', LIKED_KEY = 'favouritePatterns', SOUND_KEY = 'sound';   // preference names, see host.getPref

// The website's demo ('demo'): one section, no MIDI keyboard, nothing saved to files. Chosen by the page
// (<meta name="bullfinch-edition" content="demo">, which the website's build adds) or by ?edition=demo.
export const EDITION = typeof document === 'undefined' ? 'full'
  : (new URLSearchParams(location.search).get('edition') ?? document.querySelector('meta[name="bullfinch-edition"]')?.content) === 'demo' ? 'demo' : 'full';
export const DEMO = EDITION === 'demo';

/** The song as this edition holds it: in the demo, one section, the first verse if there is one. */
export function editionSong(song) {
  if (!DEMO || song.sections.length <= 1) return song;
  const keep = song.sections.find(s => s.kind === 'verse') ?? song.sections.find(s => s.kind === 'chorus') ?? song.sections[0];
  return { ...song, sections: [{ ...keep, arrival: null, repeats: 1 }] };
}

export const $ = sel => document.querySelector(sel);
export const host = createHost();

export const S = {
  song: null, si: 0, sel: null, ghostsOpen: false, ghosts: [], hoverGhost: null, sugList: [], replaceList: [],
  tab: 'suggest', palView: 'grid', modTarget: null, modPaths: null, modPick: false,
  trans: null,   // the open transition window, see transition.js
  // edMode: what the branches do for the selected chord: 'replace' it (default on click) or 'insert' after it.
  mainView: 'chords', patternKind: 'fit', patternFilter: { group: null, length: null, search: '' }, patternChord: null, patternMenu: false, favourites: new Set(), mapOpen: false, sideOpen: true,
  edMode: 'replace', ghostList: [], ghostCtx: null, keyScope: 'section', modeMenu: false, hoverCell: null, palPreview: null,
  hover: true, zoom: null, snap: 1, view: 'map', cvd: 'none',
  // playMode and follow only matter in the plugin; transport = the last position reported by it.
  // piano = the built-in sound is on, sound = which one; off, the plugin sends MIDI only.
  // waiting = a new instance that has not been touched: it stays silent until the first edit.
  playMode: 'section', playTarget: 0, follow: true, waiting: false, repeat: true, piano: true, sound: 'piano', transport: null, timeline: [], sequence: null, pointerBusy: false,
  noteDrag: null,   // a note of the piano roll being moved, see note-drag.js
  play: null, playStep: -1, playBeat: null, message: '', geometry: null, viewModel: null,
};
export const undo = [], redo = [];

export const clips = () => host.isPlugin ? S.sequence : null;

export const sec = () => S.song.sections[S.si];

export const prof = () => genreProfile(S.song);

export function clampSel() {
  S.si = Math.max(0, Math.min(S.si, S.song.sections.length - 1));
  if (S.patternChord >= sec().chords.length) S.patternChord = null;
  if (S.sel) { const list = partList(sec(), S.sel.part); if (!list || S.sel.idx >= list.length) { S.sel = null; S.ghostsOpen = false; } }
}

/** True while the host's transport is running and Bullfinch plays along. */
export const following = () => S.follow && !!S.transport?.playing;

export const songEnded = () => following() && S.playMode === 'song' && !S.repeat && S.transport.beat == null && S.timeline.length > 0;
