// Host implementation inside the plugin. Every call goes to a native function registered in
// src/PluginEditor.cpp; positions and loaded states come back as events.

import { getPref, setPref } from './prefs.js';

const backend = () => window.__JUCE__?.backend;
export const insidePlugin = () => !!backend();

function createBridge() {
  const pending = new Map();
  let nextId = 1;
  backend().addEventListener('__juce__complete', ({ promiseId, result }) => {
    pending.get(promiseId)?.(result);
    pending.delete(promiseId);
  });
  return (name, ...params) => new Promise(resolve => {
    const id = nextId++;
    pending.set(id, resolve);
    backend().emitEvent('__juce__invoke', { name, params, resultId: id });
  });
}

const sorted = notes => [...notes].sort((a, b) => a - b);

export function createPluginHost() {
  const call = createBridge();
  let preview = null;   // { events, onStep, onEnd }
  let lastPlayback = '';

  function endPreview() {
    const p = preview;
    preview = null;
    p?.onStep?.(-1, 0);
    p?.onEnd?.();
  }
  backend().addEventListener('preview', ({ playing, beat, id }) => {
    if (!preview || id !== preview.id) return;
    if (!playing) { endPreview(); return; }
    const i = preview.events.findIndex(e => beat >= e.start && beat < e.start + e.beats);
    preview.onStep?.(i, beat);
  });

  let playCount = 0;
  return {
    isPlugin: true,
    init: () => call('init'),
    audition(notes, { dur = 1.3, quiet = false } = {}) {
      call('audition', [{ notes: sorted(notes), start: 0, seconds: dur }], quiet ? 0.5 : 0.72);
    },
    auditionSequence(steps, tempo = 100) {
      let start = 0;
      call('audition', steps.map(s => {
        const seconds = s.beats * 60 / tempo, step = { notes: sorted(s.notes), start, seconds };
        start += seconds;
        return step;
      }), 0.68);
    },
    stopAudition() { call('audition', [], 0); },
    play(events, { tempo = 100, loop = false, onStep = null, onEnd = null } = {}) {
      if (!events.length) return;
      const first = events[0].startBeat;
      const seq = events.map(e => ({ start: e.startBeat - first, beats: e.beats, notes: sorted(e.notes) }));
      preview = { events: seq, onStep, onEnd, id: ++playCount };
      call('play', seq, tempo, loop, preview.id);
    },
    stop() { if (preview) { call('stop'); endPreview(); } },
    setTempo(bpm) { call('setTempo', bpm); },
    setPlayback(p) {
      const key = JSON.stringify(p);
      if (key !== lastPlayback) { lastPlayback = key; call('setPlayback', p); }
    },
    saveState(json, sequence) { call('saveState', json, sequence); },
    saveFile: (name, text) => call('saveFile', name, text),
    dragMidi(section) { call('dragMidi', section ?? -1); },
    getPref, setPref,
    onTransport(fn) { backend().addEventListener('transport', fn); },
    onStateLoaded(fn) { backend().addEventListener('stateLoaded', s => { lastPlayback = ''; fn(s); }); },
  };
}
