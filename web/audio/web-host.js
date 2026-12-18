// Host implementation for a plain browser: WebAudio piano, lookahead scheduler, localStorage.

import { createPiano } from './piano.js';
import { getPref, setPref } from './prefs.js';

const LOOKAHEAD = 0.12, TICK_MS = 25, STRUM = 0.008;

export function createWebHost() {
  let ctx = null, piano = null, auditioned = [];
  const transport = { playing: false };

  function context() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      piano = createPiano(ctx, { volume: 0.85 });
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** Schedules sorted notes; notes struck together are strummed lightly. Returns the voice ids. */
  function schedule(notes, t0, spb) {
    let strummed = 0;
    return notes.map((n, i) => {
      strummed = i && notes[i - 1].start === n.start ? strummed + 1 : 0;
      const when = Math.max(t0 + n.start * spb, ctx.currentTime) + strummed * STRUM;
      const id = piano.noteOn(n.note, n.velocity, when);
      piano.noteOff(id, Math.max(when + 0.03, t0 + (n.start + n.beats * 0.97) * spb));
      return id;
    });
  }

  function stopAudition() {
    if (!ctx) return;
    auditioned.forEach(id => piano.noteOff(id, ctx.currentTime + 0.02));
    auditioned = [];
  }
  function auditionNotes(notes, tempo = 100) {
    context();
    stopAudition();
    auditioned = schedule(notes, ctx.currentTime + 0.02, 60 / tempo);
  }
  function audition(pitches, { dur = 1.3, quiet = false } = {}) {
    auditionNotes([...pitches].sort((a, b) => a - b).map(note => ({ start: 0, beats: dur, note, velocity: quiet ? 0.5 : 0.72 })), 60);
  }

  // ---------------------------------------------------------------- transport (lookahead scheduler)
  const beatNow = () => (ctx.currentTime - transport.t0) / (60 / transport.tempo);

  function tick() {
    const { notes, beats, loop } = transport, spb = 60 / transport.tempo;
    const horizon = beatNow() + LOOKAHEAD / spb;
    while (transport.playing) {
      if (transport.next >= notes.length) {
        if (!loop) break;
        transport.next = 0;
        transport.cycle++;
      }
      const from = transport.next, offset = transport.cycle * beats;
      if (notes[from].start + offset > horizon) break;
      while (transport.next < notes.length && notes[transport.next].start === notes[from].start) transport.next++;
      schedule(notes.slice(from, transport.next), transport.t0 + offset * spb, spb);
    }
    if (!loop && beatNow() > beats + 0.3 / spb) { stop(); return; }
    report();
  }
  // Also called from the scheduler: requestAnimationFrame pauses in background tabs.
  function report() {
    if (!transport.playing) return;
    const beat = Math.max(0, beatNow());
    transport.onBeat?.(transport.loop ? beat % transport.beats : beat);
  }
  function animate() {
    if (!transport.playing) return;
    report();
    transport.frame = requestAnimationFrame(animate);
  }

  function play(notes, { tempo = 100, loop = false, beats, onBeat = null, onEnd = null } = {}) {
    context();
    stop();
    stopAudition();
    if (!notes.length) return;
    Object.assign(transport, { notes, tempo, loop, beats, onBeat, onEnd, playing: true, next: 0, cycle: 0, t0: ctx.currentTime + 0.08 });
    transport.timer = setInterval(tick, TICK_MS);
    tick();
    animate();
  }
  function stop() {
    if (!transport.playing) return;
    transport.playing = false;
    clearInterval(transport.timer);
    cancelAnimationFrame(transport.frame);
    piano.stopAll(ctx.currentTime + 0.01);
    transport.onEnd?.();
  }
  function setTempo(bpm) {
    if (transport.playing) transport.t0 = ctx.currentTime - beatNow() * (60 / bpm);   // keep the position
    transport.tempo = bpm;
  }

  function saveFile(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return true;
  }

  return {
    isPlugin: false,
    init: async () => ({ state: getPref('song'), playback: null }),
    audition, auditionNotes, stopAudition, play, stop, setTempo, saveFile, getPref, setPref, context,
    saveState(json) { setPref('song', json); },
    setPlayback() {}, dragMidi() {}, onTransport() {}, onStateLoaded() {},
  };
}
