// Moving a note in the piano roll: up or down, to another place in its chord. The song changes on release; until
// then only the drawing does, and the chord is heard at every step.

import { t } from '../i18n/strings.js';
import { arrangeChord, notePlaces, releaseChord, voiceSong } from '../engine/song.js';
import { selectChord } from './commands.js';
import { commit } from './edits.js';
import { cancelHover } from './listening.js';
import { SEMITONE, rollRange } from './pianoroll.js';
import { $, S, following, host, sec } from './state.js';
import { drawRoll, render } from './view.js';

let justMoved = false;
/** The click that follows a note let go: it has been dealt with here. */
export const noteJustMoved = () => justMoved;

const hear = v => { if (!S.play && !following()) host.audition([v.bass, ...v.upper]); };
const nameOf = idx => S.viewModel.body[idx].name;

export function releaseNotes(idx) {
  commit(() => releaseChord(S.song, S.si, idx), t('roll.released', { chord: nameOf(idx) }), { revoiced: true });
  hear(voiceSong(S.song)[S.si].body[idx]);
}

export function bindNoteDrag() {
  $('#roll').addEventListener('pointerdown', e => {
    const block = e.target.closest('[data-voice]');
    if (!block || e.button !== 0 || S.noteDrag) return;
    e.preventDefault();
    cancelHover();
    const idx = +block.closest('[data-idx]').dataset.idx, voice = +block.dataset.voice, body = voiceSong(S.song)[S.si].body;
    const { bass, upper } = body[idx], range = rollRange(body);
    S.pointerBusy = true;
    S.noteDrag = { idx, id: sec().chords[idx].id, section: sec().id, voice, y0: e.clientY, from: upper[voice], others: upper.filter((_, k) => k !== voice), voicing: { bass, upper }, moved: false, range,
      places: notePlaces(S.song, S.si, idx, voice).filter(m => m > range.lo && m < range.hi) };
    document.body.classList.add('note-moving');
    drawRoll();
  });
  const end = keep => {
    const d = S.noteDrag;
    if (!d) return;
    S.noteDrag = null; S.pointerBusy = false;
    document.body.classList.remove('note-moving');
    justMoved = true; setTimeout(() => { justMoved = false; }, 0);
    // The song may have been replaced meanwhile, for example by the host.
    if (sec().id !== d.section || sec().chords[d.idx]?.id !== d.id) { render(); return; }
    // The drawing has changed under the pointer, so the browser may send no click of its own.
    if (keep && !d.moved) selectChord('body', d.idx);
    else if (keep && d.voicing.upper[d.voice] !== d.from) commit(() => arrangeChord(S.song, S.si, d.idx, d.voicing), t('roll.arranged', { chord: nameOf(d.idx) }), { revoiced: true });
    else drawRoll();
  };
  // Followed on the whole document, so leaving the roll mid-drag loses nothing.
  document.addEventListener('pointermove', e => {
    const d = S.noteDrag;
    if (!d) return;
    if (!e.buttons) { end(false); return; }   // let go where nothing told this window
    const wanted = d.from + (d.y0 - e.clientY) / SEMITONE, now = d.voicing.upper[d.voice];
    const to = d.places.reduce((best, m) => Math.abs(m - wanted) < Math.abs(best - wanted) ? m : best);
    if (to === now) return;
    const upper = [...d.others, to].sort((a, b) => a - b);
    d.voicing = { bass: d.voicing.bass, upper }; d.voice = upper.indexOf(to); d.moved = true;
    hear(d.voicing);
    drawRoll();
  });
  document.addEventListener('pointerup', () => end(true));
  document.addEventListener('pointercancel', () => end(false));
  document.addEventListener('keydown', e => {
    if (!S.noteDrag) return;
    e.stopPropagation();   // no undo or delete under a note in the hand
    if (e.key === 'Escape') end(false);
  }, true);
}
