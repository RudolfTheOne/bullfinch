// The transition window: how a section comes in after the one before. One click sets the key, puts in the chords
// that lead there and plays the change. However many ways are tried while it is open, they are one step of undo.

import { applyModulation, bridgeInto, entryOf, keyMoods, plainKey, seamOf, smoothPath } from '../engine/modulation.js';
import { pinVoicings } from '../engine/song.js';
import { keysEqual } from '../engine/keys.js';
import { commit, persist } from './edits.js';
import { leaveHover, playSteps } from './listening.js';
import { stopIfPlaying } from './playback.js';
import { $, S, following, host, prof, sec, SIDE_KEY, undo } from './state.js';
import { render, renderTransitionPop, transitionAt } from './view.js';

const DIRECT = { id: 'direct', bridge: [] };
const beats = () => Math.min(4, prof().beatsPerChord || 4);

/** Opens the window for section si under (or, near the bottom, above) what was clicked. */
export function openTransition(si, anchor) {
  const at = entryOf(S.song, si), id = S.song.sections[at]?.id;
  if (at < 1) return;
  if (S.trans?.id === id) { closeTransition(); return; }
  leaveHover();
  pinVoicings(S.song);
  const r = anchor.getBoundingClientRect();
  // smooth: null until the box is ticked or cleared by hand; a new key then comes in smoothly.
  S.trans = { id, before: JSON.stringify(S.song), si: S.si, sel: S.sel, ghostsOpen: S.ghostsOpen, changed: false, smooth: null, at: { left: r.left, top: r.top, bottom: r.bottom } };
  renderTransitionPop();
}

/** keep = false puts the song back as it was when the window opened. */
export function closeTransition({ keep = true } = {}) {
  const tr = S.trans;
  if (!tr) return;
  S.trans = null;
  leaveHover();
  if (keep || !tr.changed) { renderTransitionPop(); return; }
  stopIfPlaying();
  undo.pop();
  S.song = JSON.parse(tr.before);
  S.si = tr.si; S.sel = tr.sel; S.ghostsOpen = tr.ghostsOpen; S.message = '';
  persist(); render();
}

/** The chords around the change, unless the song is already playing along with the host. */
export function playSeamInto(si) {
  if (following()) return;
  playSteps(seamOf(S.song, si).filter(e => e.voicing).map(e => ({ notes: e.voicing.notes, beats: Math.min(e.beats, 3) })), S.song.tempo);
}

/** Every choice starts again from the song as it was, so nothing adds up. */
function choose(key, smooth) {
  const tr = S.trans, viewed = sec().id;
  stopIfPlaying();
  if (tr.changed) { undo.pop(); S.song = JSON.parse(tr.before); }
  commit(() => {
    const at = S.song.sections.findIndex(s => s.id === tr.id), from = S.song.sections[at - 1].key;
    if (keysEqual(key, from)) plainKey(S.song, at, key);
    else applyModulation(S.song, at, key, (smooth && smoothPath(S.song, at, key, beats())) || DIRECT);
    const i = S.song.sections.findIndex(s => s.id === viewed);
    S.si = i >= 0 ? i : S.song.sections.findIndex(s => s.id === tr.id) - 1;
    S.sel = null; S.ghostsOpen = !sec().chords.length;
  }, '', { transition: true });
  tr.changed = true;
  playSeamInto(transitionAt());
}

function more() {
  S.si = transitionAt();
  closeTransition();
  S.sel = null; S.ghostsOpen = !sec().chords.length;
  S.mainView = 'chords'; S.tab = 'modulate'; S.modTarget = null; S.modPick = false;
  if (!S.sideOpen) { S.sideOpen = true; host.setPref(SIDE_KEY, '1'); }
  render();
}

export function bindTransition() {
  const pop = $('#transPop');
  pop.addEventListener('click', e => {
    const mood = e.target.closest('[data-mood]');
    const at = transitionAt();
    if (mood) {
      const now = S.song.sections[at].key, option = keyMoods(S.song.sections[at - 1].key).find(m => m.id === mood.dataset.mood);
      if (!option || keysEqual(option.key, now)) playSeamInto(at);   // the one it already has: only to hear it
      else choose(option.key, S.trans.smooth ?? true);
    } else if (e.target.closest('[data-smooth]')) {
      S.trans.smooth = !bridgeInto(S.song, at).length;
      choose(S.song.sections[at].key, S.trans.smooth);
    } else if (e.target.closest('[data-transmore]')) more();
    else if (e.target.closest('[data-transdone]')) closeTransition();
  });
  // Whatever opens the window, wherever it is drawn: data-trans = the section entered.
  document.addEventListener('click', e => {
    const opener = e.target.closest?.('[data-trans]');
    if (opener) { e.stopPropagation(); openTransition(+opener.dataset.trans, opener); }
  }, true);
  document.addEventListener('pointerdown', e => { if (S.trans && !e.target.closest?.('#transPop, [data-trans]')) closeTransition(); }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !S.trans) return;
    e.preventDefault(); e.stopPropagation();
    closeTransition({ keep: false });
  }, true);
  window.addEventListener('resize', () => closeTransition());
}
