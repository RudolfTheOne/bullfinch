// The keyboard assistant of src/Keyboard.h for the browser, where no plugin plays the keys. It works on the same
// map (compileKeyboard in engine/keyboard.js); the loop is not silenced under a chord, and the right hand alone
// always changes the selected chord, the last left one or the tonic.

import { modifierOf } from '../engine/keyboard.js';

/** sink: { noteOn(note, velocity), noteOff(note) }. */
export function createChordKeyboard(sink) {
  const left = new Set();
  let modifier = -1, modifierKey = -1, lastRoot = -1, sounding = [], source = 'none', root = -1, played = 0, chordVelocity = 0.7, pedalDown = false;

  function silence() { sounding.forEach(n => sink.noteOff(n)); sounding = []; }
  function play(notes, velocity) { silence(); sounding = [...notes]; sounding.forEach(n => sink.noteOn(n, velocity)); }
  function release() { silence(); source = 'none'; }

  return {
    noteOn(map, sectionIndex, note, velocity) {
      const section = map?.sections?.[Math.max(0, Math.min(sectionIndex, map.sections.length - 1))];
      if (!section) return;
      if (note < map.split) {
        left.add(note);
        const pc = note % 12, m = Math.max(0, modifier);
        play(section.left[pc][m], velocity);
        source = 'left'; root = lastRoot = pc; played = m; chordVelocity = velocity;
        return;
      }
      const m = modifierOf(note, map.split);
      if (m < 0) return;
      modifier = m; modifierKey = note; played = m;
      if (source === 'left') { play(section.left[root][m], chordVelocity); return; }
      root = lastRoot >= 0 ? lastRoot : section.tonic;
      play(map.target ? map.target[m] : section.left[root][m], velocity);
      source = 'target';
      if (map.target) root = -1;
    },
    noteOff(note) {
      if (left.has(note)) {
        left.delete(note);
        if (source === 'left' && !left.size && !pedalDown) release();
      } else if (note === modifierKey) {
        modifier = modifierKey = -1;
        if (source === 'target' && !pedalDown) release();
      }
    },
    pedal(down) {
      pedalDown = down;
      if (!down && ((source === 'left' && !left.size) || (source === 'target' && modifier < 0))) release();
    },
    allOff() { left.clear(); modifier = modifierKey = -1; pedalDown = false; release(); },
    state: () => ({ root: source === 'none' ? -1 : root, modifier: source === 'none' ? -1 : played, source }),
  };
}
