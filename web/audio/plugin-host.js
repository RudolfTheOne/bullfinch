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

const toSequence = (notes, beats) => ({ notes: notes.map(n => [n.start, n.beats, n.note, n.velocity]), sections: beats ? [{ start: 0, beats }] : [] });

export function createPluginHost() {
  const call = createBridge();
  let preview = null;   // { id, onBeat, onEnd }
  let lastPlayback = '', lastKeyboard = '', playCount = 0;

  function endPreview() {
    const p = preview;
    preview = null;
    p?.onEnd?.();
  }
  backend().addEventListener('preview', ({ playing, beat, id }) => {
    if (!preview || id !== preview.id) return;
    if (playing) preview.onBeat?.(beat); else endPreview();
  });

  return {
    isPlugin: true,
    init: () => call('init'),
    audition(pitches, { dur = 1.3, quiet = false } = {}) {
      call('audition', toSequence(pitches.map(note => ({ start: 0, beats: dur, note, velocity: quiet ? 0.5 : 0.72 }))), 60);
    },
    auditionNotes(notes, tempo = 100) { call('audition', toSequence(notes), tempo); },
    stopAudition() { call('audition', toSequence([]), 60); },
    play(notes, { tempo = 100, loop = false, beats, onBeat = null, onEnd = null } = {}) {
      if (!notes.length) return;
      preview = { id: ++playCount, onBeat, onEnd };
      call('play', toSequence(notes, beats), tempo, loop, preview.id);
    },
    stop() { if (preview) { call('stop'); endPreview(); } },
    setTempo(bpm) { call('setTempo', bpm); },
    setPlayback(p) {
      const key = JSON.stringify(p);
      if (key !== lastPlayback) { lastPlayback = key; call('setPlayback', p); }
    },
    saveState(json, sequence, edited = true) { call('saveState', json, sequence, edited); },
    setKeyboard(map) {
      const key = JSON.stringify(map);
      if (key !== lastKeyboard) { lastKeyboard = key; call('setKeyboard', map); }
    },
    playKey(note, velocity) { call('playKey', note, velocity); },
    listenToMidi() {},
    onKeyboard(fn) { backend().addEventListener('keyboard', fn); },
    saveFile: (name, text) => call('saveFile', name, text),
    dragMidi(section) { call('dragMidi', section ?? -1); },
    openPatternsFolder() { call('openPatternsFolder'); },
    checkForUpdates() { call('checkForUpdates'); },
    installUpdate() { call('installUpdate'); },
    openReleases() { call('openReleases'); },
    openSupport() { call('openSupport'); },
    getPref, setPref,
    onUpdate(fn) { backend().addEventListener('update', fn); },
    onTransport(fn) { backend().addEventListener('transport', fn); },
    onStateLoaded(fn) { backend().addEventListener('stateLoaded', s => { lastPlayback = lastKeyboard = ''; fn(s); }); },
  };
}
