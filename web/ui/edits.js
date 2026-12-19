// Changes of the song, with undo, and what is saved along with it.

import { colors, setColors, themeDefaults } from './colors.js';
import { sectionName } from './names.js';
import { esc } from './panels.js';
import { THEMES, THEME_IDS, setThemeId, themeId } from './theme.js';
import { compileSequence, timeline, toJSON } from '../engine/song.js';
import { $, S, THEME_KEY, clampSel, host, redo, undo } from './state.js';
import { render } from './view.js';

export function commit(fn, msg = '') {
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
export function persist({ edited = true } = {}) {
  S.timeline = timeline(S.song).events;
  const compiled = S.sequence = compileSequence(S.song);
  compiled.sections.forEach((c, i) => { c.name = sectionName(S.song, i); });
  host.saveState(toJSON(S.song), compiled, edited);
}

export function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(S.song)); S.song = JSON.parse(undo.pop()); clampSel(); persist(); render(); }

export function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(S.song)); S.song = JSON.parse(redo.pop()); clampSel(); persist(); render(); }

/** Colours chosen in the sampler belong to the song, per theme. */
export function keepColors() { S.song.ui = { themeColors: { ...S.song.ui?.themeColors, [themeId()]: colorsOverride() } }; persist(); }

export function colorsOverride() { const c = colors(), d = themeDefaults(), o = {}; for (const k in c) if (c[k] !== d[k]) o[k] = c[k]; return o; }

export function storedColors(song = S.song) { return song.ui?.themeColors?.[themeId()] || {}; }

/** Switch the visual theme (a preference of this computer, not of the song). */
export function applyTheme(id, { save = true } = {}) {
  setThemeId(id);
  if (save) host.setPref(THEME_KEY, themeId());
  setColors(storedColors());
  const sel = $('#themeSel');
  if (sel) sel.innerHTML = THEME_IDS.map(k => `<option value="${k}"${k === themeId() ? ' selected' : ''}>${esc(THEMES[k].name)}</option>`).join('');
}
