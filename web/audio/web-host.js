// Host implementation for a plain browser: WebAudio instrument, lookahead scheduler, localStorage.

import { createChordKeyboard } from './chord-keyboard.js';
import { createInstrument } from './instrument.js';
import { getPref, setPref } from './prefs.js';

const LOOKAHEAD = 0.12, TICK_MS = 25, STRUM = 0.008;

export function createWebHost() {
  let ctx = null, instrument = null, sound = 'piano', auditioned = [];
  const transport = { playing: false };

  function context() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      instrument = createInstrument(ctx);
      instrument.setSound(sound);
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
      const id = instrument.noteOn(n.note, n.velocity, when);
      instrument.noteOff(id, Math.max(when + 0.03, t0 + (n.start + n.beats * 0.97) * spb));
      return id;
    });
  }

  function stopAudition() {
    if (!ctx) return;
    auditioned.forEach(id => instrument.noteOff(id, ctx.currentTime + 0.02));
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
    instrument.stopAll(ctx.currentTime + 0.01);
    transport.onEnd?.();
  }
  function setTempo(bpm) {
    if (transport.playing) transport.t0 = ctx.currentTime - beatNow() * (60 / bpm);   // keep the position
    transport.tempo = bpm;
  }

  // ---------------------------------------------------------------- MIDI keyboard (Web MIDI and the keys on screen)
  let keyMap = null, section = 0, strikes = 0, midiAsked = false, keyPedal = false;
  const held = new Set(), plainVoices = new Map(), chordVoices = new Map(), pedalled = new Set(), keyListeners = [];
  const chords = createChordKeyboard({
    noteOn(note, velocity) { chordVoices.set(note, instrument.noteOn(note, velocity, ctx.currentTime + 0.005 + chordVoices.size * STRUM)); },
    noteOff(note) { if (chordVoices.has(note)) instrument.noteOff(chordVoices.get(note), ctx.currentTime + 0.01); chordVoices.delete(note); },
  });
  const assist = () => keyMap?.mode === 'assist';
  const reportKeys = () => { const s = { held: [...held].sort((a, b) => a - b), strikes, ...chords.state() }; keyListeners.forEach(fn => fn(s)); };

  function plainKey(note, velocity) {
    const snapped = note + (keyMap?.sections?.[section]?.snap[note % 12] ?? 0);
    if (velocity > 0) {
      if (plainVoices.has(note)) instrument.noteOff(plainVoices.get(note).id, ctx.currentTime + 0.01);
      plainVoices.set(note, { id: instrument.noteOn(snapped, velocity, ctx.currentTime + 0.005) });
      pedalled.delete(note);
    } else if (plainVoices.has(note)) {
      if (keyPedal) { pedalled.add(note); return; }
      instrument.noteOff(plainVoices.get(note).id, ctx.currentTime + 0.01);
      plainVoices.delete(note);
    }
  }
  function key(note, velocity) {
    context();
    if (velocity > 0) { held.add(note); strikes++; } else held.delete(note);
    if (!assist()) plainKey(note, velocity);
    else if (velocity > 0) chords.noteOn(keyMap, section, note, velocity);
    else chords.noteOff(note);
    reportKeys();
  }
  function pedal(down) {
    keyPedal = down;
    if (assist()) chords.pedal(down);
    else if (!down) { pedalled.forEach(n => plainKey(n, 0)); pedalled.clear(); }
    reportKeys();
  }
  function onMidi({ data: [status, a, b] }) {
    const type = status & 0xf0;
    if (type === 0x90 && b > 0) key(a, b / 127);
    else if (type === 0x80 || type === 0x90) key(a, 0);
    else if (type === 0xb0 && a === 64) pedal(b >= 64);
  }
  async function listenToMidi() {
    if (midiAsked || !navigator.requestMIDIAccess) return;
    midiAsked = true;
    try {
      const access = await navigator.requestMIDIAccess();
      const attach = () => access.inputs.forEach(input => { input.onmidimessage = onMidi; });
      attach();
      access.onstatechange = attach;
    } catch { /* no permission: the keys on screen still play */ }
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
    openSupport() { window.open('https://rudolftheone.github.io/bullfinch/#donate', '_blank', 'noopener'); },
    setPlayback(p) {
      section = p.section ?? 0;
      if (p.sound && p.sound !== sound) { sound = p.sound; instrument?.setSound(sound); }
    },
    instrument: () => instrument,
    setKeyboard(map) {
      if (assist() && map.mode !== 'assist') chords.allOff();
      keyMap = map;
    },
    playKey: key,
    listenToMidi,
    onKeyboard(fn) { keyListeners.push(fn); },
    dragMidi() {}, onTransport() {}, onStateLoaded() {},
  };
}
