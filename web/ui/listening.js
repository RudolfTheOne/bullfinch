// Short previews: what is heard when the pointer rests on something or ▶ is pressed.

import { getPattern } from '../engine/patterns.js';
import { cloneSong, notesOf, timeline } from '../engine/song.js';
import { S, following, host, sec } from './state.js';

let hoverTimer = null;

// A preview needs the pointer to move onto something. When the page changes under a pointer at rest (the update
// notes in the menu shrink to one line), the browser reports an entry too, and a chord would sound by itself.
let lastPointer = '', movedAt = -Infinity;
if (typeof document !== 'undefined') document.addEventListener('pointermove', e => {
  const at = e.screenX + ',' + e.screenY;
  if (at !== lastPointer) { lastPointer = at; movedAt = performance.now(); }
}, { capture: true, passive: true });
const pointerMoved = () => performance.now() - movedAt < 400;

export function hoverAudition(fn) {
  clearTimeout(hoverTimer);
  if (!S.hover || S.play || following() || !pointerMoved()) return;
  hoverTimer = setTimeout(fn, 240);
}

export function cancelHover() { clearTimeout(hoverTimer); }

// A chord just heard is not struck again: pointing at it and then clicking it, or the stage redrawing under the
// pointer after the click, would sound it twice.
const REHEAR_MS = 1500;
let heard = { key: null, at: -Infinity };
/** Plays fn unless the same thing (key) sounded less than REHEAR_MS ago. */
export function hearOnce(key, fn) {
  const now = performance.now();
  if (heard.key === key && now - heard.at < REHEAR_MS) return;
  heard = { key, at: now };
  fn();
}

/** Hover = the one chord, short, once per entry. */
export function hoverChord(notes) { hoverAudition(() => host.audition(notes, { dur: 1.1 })); }

/** The first bars of the section in another pattern, or from the chord whose pattern is being chosen. */
export function auditionPattern(id, at = S.patternChord) {
  if (S.play || following() || !sec().chords.length) return;
  const song = cloneSong(S.song), section = song.sections[S.si];
  if (at == null) section.pattern = id; else section.chords[at].pattern = id;
  const events = timeline(song, { mode: 'section', sectionIdx: S.si }).events.slice(at ?? 0), first = events[0].startBeat;
  // Long patterns get four bars, so that more than the opening is heard.
  const length = Math.min(16, Math.max(8, events[0].beats, getPattern(id).bars * 4));
  host.auditionNotes(notesOf(song, events).map(n => ({ ...n, start: n.start - first })).filter(n => n.start < length)
    .map(n => ({ ...n, beats: Math.min(n.beats, length - n.start) })), S.transport?.bpm || S.song.tempo);
}

export function leaveHover() { cancelHover(); host.stopAudition(); }

/** steps = [{ notes, beats }], one chord after another. */
export function playSteps(steps, tempo) {
  let start = 0;
  host.auditionNotes(steps.flatMap(({ notes, beats }) => {
    const at = start;
    start += beats;
    return [...notes].sort((a, b) => a - b).map(note => ({ start: at, beats, note, velocity: 0.68 }));
  }), tempo);
}

export function auditionInContext(prevV, v, nextV = null) {
  const steps = [];
  if (prevV) steps.push({ notes: prevV.notes, beats: 1 });
  steps.push({ notes: v.notes, beats: 2 });
  if (nextV) steps.push({ notes: nextV.notes, beats: 1.5 });
  playSteps(steps, Math.max(80, S.song.tempo));
}
