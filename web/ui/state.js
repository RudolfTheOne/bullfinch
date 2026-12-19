// What the window shows and works on. Everything here is read by all its parts; the song is changed in edits.js.

import { createHost } from '../audio/host.js';
import { genreProfile, partList } from '../engine/song.js';

export const THEME_KEY = 'theme', HOVER_KEY = 'hover', MAP_KEY = 'map', SIDE_KEY = 'side', LIKED_KEY = 'favouritePatterns';   // preference names, see host.getPref

export const $ = sel => document.querySelector(sel);
export const host = createHost();

export const S = {
  song: null, si: 0, sel: null, ghostsOpen: false, ghosts: [], hoverGhost: null, sugList: [], replaceList: [],
  tab: 'suggest', palView: 'grid', modTarget: null, modPaths: null, hoverPath: null,
  // edMode: what the branches do for the selected chord: 'replace' it (default on click) or 'insert' after it.
  mainView: 'chords', patternKind: 'fit', patternFilter: { group: null, length: null, search: '' }, patternChord: null, patternMenu: false, favourites: new Set(), mapOpen: false, sideOpen: true,
  edMode: 'replace', ghostList: [], ghostCtx: null, keyScope: 'section', modeMenu: false, hoverCell: null, palPreview: null,
  hover: true, zoom: null, snap: 1, view: 'map', cvd: 'none',
  // playMode and follow only matter in the plugin; transport = the last position reported by it.
  // waiting = a new instance that has not been touched: it stays silent until the first edit.
  playMode: 'section', playTarget: 0, follow: true, waiting: false, repeat: true, piano: true, transport: null, timeline: [], sequence: null, pointerBusy: false,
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
