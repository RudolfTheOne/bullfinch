// Host implementation for a plain browser: WebAudio piano, lookahead scheduler, localStorage.

import { createPiano } from './piano.js';
import { getPref, setPref } from './prefs.js';

export function createWebHost() {
  let ctx = null, piano = null;
  let auditionHandles = [];
  const transport = { playing: false, timer: null, raf: null, events: [], tempo: 100, loop: false, t0: 0, next: 0, cycle: 0, totalBeats: 0, onStep: null, onEnd: null, lastStep: -1 };

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      piano = createPiano(ctx, { volume: 0.85 });
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function stopAudition() {
    if (!ctx) return;
    const now = ctx.currentTime;
    auditionHandles.forEach(h => h.stop(now + 0.02));
    auditionHandles = [];
  }

  function audition(notes, { dur = 1.3, quiet = false } = {}) {
    ensure();
    stopAudition();
    const n = [...notes].sort((a, b) => a - b);
    const vel = quiet ? 0.5 : 0.72;
    auditionHandles.push(piano.playNotes(n, { when: ctx.currentTime + 0.01, duration: dur, velocity: vel }));
  }

  function auditionSequence(steps, tempo = 100) {
    ensure();
    stopAudition();
    const spb = 60 / tempo;
    let t = ctx.currentTime + 0.03;
    steps.forEach(s => {
      const dur = s.beats * spb;
      auditionHandles.push(piano.playNotes([...s.notes].sort((a, b) => a - b), { when: t, duration: dur * 0.98, velocity: 0.68 }));
      t += dur;
    });
  }

  // ---------------------------------------------------------------- transport (lookahead scheduler)
  const LOOKAHEAD = 0.12, TICK = 25;
  function schedule() {
    const spb = 60 / transport.tempo;
    const horizon = ctx.currentTime + LOOKAHEAD;
    while (transport.playing) {
      const ev = transport.events[transport.next];
      if (!ev) {
        if (transport.loop && transport.events.length) {
          transport.cycle++; transport.next = 0;
          continue;
        }
        break;
      }
      const start = transport.t0 + (transport.cycle * transport.totalBeats + ev.startBeat) * spb;
      if (start > horizon) break;
      const dur = ev.beats * spb;
      piano.playNotes([...ev.notes].sort((a, b) => a - b), { when: Math.max(start, ctx.currentTime), duration: dur * 0.97, velocity: 0.7, strum: 0.008 });
      transport.next++;
    }
    const endT = transport.t0 + transport.totalBeats * spb;
    if (!transport.loop && ctx.currentTime > endT + 0.3 && transport.next >= transport.events.length) { stop(true); return; }
    report();
  }
  // Position is reported from the scheduler tick too: requestAnimationFrame pauses in background tabs.
  function report() {
    if (!transport.playing) return;
    const spb = 60 / transport.tempo;
    const beat = (ctx.currentTime - transport.t0) / spb;
    const inCycle = transport.loop && transport.totalBeats ? ((beat % transport.totalBeats) + transport.totalBeats) % transport.totalBeats : beat;
    let idx = -1;
    for (let i = 0; i < transport.events.length; i++) {
      const e = transport.events[i];
      if (inCycle >= e.startBeat && inCycle < e.startBeat + e.beats) { idx = i; break; }
    }
    if (transport.onStep) transport.onStep(idx, inCycle);
  }
  function animate() {
    if (!transport.playing) return;
    report();
    transport.raf = requestAnimationFrame(animate);
  }

  function play(events, { tempo = 100, loop = false, onStep = null, onEnd = null } = {}) {
    ensure();
    stop(false);
    stopAudition();
    if (!events.length) return;
    const first = events[0].startBeat;
    transport.events = events.map(e => ({ ...e, startBeat: e.startBeat - first }));
    transport.totalBeats = transport.events.reduce((m, e) => Math.max(m, e.startBeat + e.beats), 0);
    Object.assign(transport, { tempo, loop, onStep, onEnd, playing: true, next: 0, cycle: 0, t0: ctx.currentTime + 0.08 });
    transport.timer = setInterval(schedule, TICK);
    schedule();
    animate();
  }

  function stop(natural = false) {
    if (!transport.playing) return;
    transport.playing = false;
    clearInterval(transport.timer);
    cancelAnimationFrame(transport.raf);
    if (ctx && !natural) piano.stopAll(ctx.currentTime + 0.01);
    if (transport.onStep) transport.onStep(-1, 0);
    if (transport.onEnd) transport.onEnd();
  }

  function setTempo(bpm) {
    if (!transport.playing) { transport.tempo = bpm; return; }
    // Keep the current position when the tempo changes.
    const beat = (ctx.currentTime - transport.t0) / (60 / transport.tempo);
    transport.tempo = bpm;
    transport.t0 = ctx.currentTime - beat * (60 / bpm);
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
    audition, auditionSequence, stopAudition, play, stop, setTempo, saveFile, getPref, setPref,
    saveState(json) { setPref('song', json); },
    setPlayback() {}, dragMidi() {}, onTransport() {}, onStateLoaded() {},
    context: () => ensure(),
  };
}
