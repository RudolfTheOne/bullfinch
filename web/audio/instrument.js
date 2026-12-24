// The two built-in sounds in a browser: recorded notes, played back a little faster or slower. The twin of
// src/Instrument.cpp, which says more; both read the packs in web/sounds, made by scripts/make-sounds.mjs.
//
// A pack is fetched when its sound is first needed. Until then notes play with the sound that is already there, at
// first the small synthesised piano of piano.js, which also stands in where a browser cannot read the recordings.

import { createPiano } from './piano.js';

const RATE = 44100, MAX_VOICES = 40, TWO_PI = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), frequencyOf = m => 440 * 2 ** ((m - 69) / 12);

/** room.seconds: how long bass and middle ring; high: how much shorter the treble does; wet: how much is heard. */
export const SOUNDS = {
  piano: { file: 'piano.bin', gain: 0.34, release: 0.11, room: { seconds: 2.6, high: 0.4, pre: 0.022, wet: 0.2 }, undamped: 89 },
  'warm-keys': { file: 'warm-keys.bin', gain: 0.085, release: 0.12, room: { seconds: 2.1, high: 0.6, pre: 0.012, wet: 0.2 }, chorus: 0.3 },
};
const AT_ONCE = [36, 78];   // decoded as soon as the pack is here; the other keys when they are first played

/** A pack → { rate, keys: [{ note, soft, loud }] }, each recording with its Ogg file in `ogg`. */
export function readPack(data) {
  const size = new DataView(data).getUint32(0, true), header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)));
  const keys = [];
  for (const s of header.samples) {
    if (keys.at(-1)?.note !== s.note) keys.push({ note: s.note, soft: null, loud: null });
    keys.at(-1)[s.layer ? 'loud' : 'soft'] = { ...s, ogg: data.slice(4 + size + s.offset, 4 + size + s.offset + s.bytes) };
  }
  return { rate: header.rate, keys };
}

/** How much of the loud and of the soft recording a note takes. Their strings swing together, so the shares add up. */
export const loudShare = velocity => clamp((velocity - 0.35) / 0.25, 0, 1);

/** The recording as an AudioBuffer, decoded once. */
function decode(recording) {
  recording.decoding ??= new OfflineAudioContext(2, 1, RATE).decodeAudioData(recording.ogg).then(buffer => {
    recording.ogg = null;
    if (recording.loop) {   // the loop closes by itself; this only hides what the compression added
      const [from, to] = recording.loop, n = 256;
      for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n; i++) { const k = (i + 1) / n; d[to - n + i] = d[to - n + i] * (1 - k) + d[from - n + i] * k; } }
    }
    return (recording.buffer = buffer);
  });
  return recording.decoding;
}

/** A few early reflections, then a dense tail whose treble dies away faster than its bass. */
function impulse(ctx, { seconds, high, pre }) {
  const sr = ctx.sampleRate, len = Math.floor(sr * seconds * 1.1), buf = ctx.createBuffer(2, len, sr), first = Math.floor(pre * sr);
  for (let ch = 0; ch < 2; ch++) {
    let seed = ch ? 71 : 29;
    const random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const d = buf.getChannelData(ch), a0 = 1 - Math.exp(-TWO_PI * 180 / sr), a1 = 1 - Math.exp(-TWO_PI * 1200 / sr), a2 = 1 - Math.exp(-TWO_PI * 6500 / sr);
    let low = 0, all = 0, sub = 0, energy = 0;
    for (let i = first; i < len; i++) {
      const t = (i - first) / sr, noise = random() * 2 - 1;
      low += a1 * (noise - low); all += a2 * (noise - all); sub += a0 * (low - sub);
      d[i] = ((low - sub) * 1.6 * Math.exp(-6.9 * t / seconds) + (all - low) * 0.8 * Math.exp(-6.9 * t / (seconds * high))) * (1 - Math.exp(-t / 0.018));
    }
    for (let k = 0; k < 7; k++) { const at = first + Math.floor((0.004 + 0.045 * random()) * sr); for (let j = 0; j < 40; j++) d[at + j] += (k % 2 ? -1 : 1) * 0.05 * (1 - k / 9) * Math.sin(Math.PI * j / 40); }
    for (const x of d) energy += x * x;
    for (let i = 0; i < len; i++) d[i] /= Math.sqrt(energy);
  }
  return buf;
}

export function createInstrument(ctx, { destination = ctx.destination, volume = 0.85, sound = 'piano' } = {}) {
  const node = (type, o = {}) => { const n = ctx['create' + type](); for (const k in o) { if (n[k] instanceof AudioParam) n[k].value = o[k]; else n[k] = o[k]; } return n; };
  const chain = (...nodes) => { nodes.reduce((a, b) => (a.connect(b), b)); return nodes.at(-1); };

  const standIn = createPiano(ctx, { destination, volume });
  const packs = {}, buses = {}, voices = new Set();
  let wanted = sound, playing = null;   // playing = the last sound that was ready; null = the stand-in

  /** What a sound's notes go through together: chorus, room and limiter. */
  function busOf(id) {
    if (buses[id]) return buses[id];
    const { gain, room, chorus } = SOUNDS[id], bus = node('Gain', { gain }), mixed = node('Gain');
    const limiter = node('DynamicsCompressor', { threshold: -9, knee: 6, ratio: 12, attack: 0.002, release: 0.18 });
    bus.connect(limiter); bus.connect(mixed);
    if (chorus) {   // only above the bass, which stays in the middle
      const high = chain(bus, node('BiquadFilter', { type: 'highpass', frequency: 200, Q: 0.6 }));
      for (const [pan, delayTime, rate, depth] of [[-0.8, 0.0092, 0.31, 0.0017], [0.8, 0.0121, 0.43, -0.0017], [0.24, 0.0157, 0.57, 0.0017]]) {
        const delay = node('Delay', { delayTime }), lfo = node('Oscillator', { frequency: rate }), out = node('StereoPanner', { pan });
        chain(lfo, node('Gain', { gain: depth })).connect(delay.delayTime); lfo.start();
        chain(high, delay, node('Gain', { gain: chorus }), out);
        out.connect(limiter); out.connect(mixed);
      }
    }
    chain(mixed, node('Gain', { gain: room.wet * 1.6 }), node('Convolver', { normalize: false, buffer: impulse(ctx, room) }), limiter);
    chain(limiter, node('Gain', { gain: volume }), destination);
    return (buses[id] = bus);
  }

  /** Fetches a sound, once. A failed download is tried again when the sound is next chosen. */
  function load(id) {
    packs[id] ??= (async () => {
      const response = await fetch(new URL('../sounds/' + SOUNDS[id].file, import.meta.url));
      if (!response.ok) throw new Error(`${response.status}`);
      const pack = readPack(await response.arrayBuffer());
      await Promise.all(pack.keys.filter(k => k.note >= AT_ONCE[0] && k.note <= AT_ONCE[1]).map(k => decode(k.loud)));
      busOf(id);
      pack.ready = true;
      packs[id].pack = pack;
      if (wanted === id) playing = id;
      return true;
    })().catch(e => { console.warn(`Bullfinch: the sound "${id}" could not be loaded (${e.message}).`); delete packs[id]; return false; });
    return packs[id];
  }
  function setSound(id) {
    if (!SOUNDS[id]) return Promise.resolve(false);
    wanted = id;
    if (packs[id]?.pack) playing = id;
    return load(id);
  }

  function release(voice, when, tau) {
    when = Math.max(when, ctx.currentTime);
    if (voice.done || when >= voice.releaseAt) return;
    voice.damper.gain.cancelScheduledValues(when);
    voice.damper.gain.setTargetAtTime(0, when, tau);
    voice.releaseAt = when;
    voice.end = when + tau * 12;
    voice.sources.forEach(s => s.stop(voice.end));
  }
  function finish(voice) {
    voice.done = true;
    voices.delete(voice);
    voice.nodes.forEach(n => n.disconnect());
  }

  /** Starts a note and returns its voice, for noteOff. */
  function noteOn(midi, velocity = 0.8, when = ctx.currentTime) {
    if (!playing) return { standIn: standIn.noteOn(midi, velocity, when) };
    const note = clamp(Math.round(midi), 21, 108), v = clamp(velocity, 0.02, 1), start = Math.max(when, ctx.currentTime);
    const { release: tau, undamped } = SOUNDS[playing];
    let oldest = null, live = 0;
    for (const o of voices) {
      if (o.start > start || o.end <= start) continue;
      if (o.note === note) release(o, start, 0.05);
      if (o.releaseAt > start) { live++; if (!oldest || o.start < oldest.start) oldest = o; }
    }
    if (live >= MAX_VOICES) release(oldest, start, 0.02);

    const key = packs[playing].pack.keys.reduce((a, b) => (Math.abs(b.note - note) < Math.abs(a.note - note) ? b : a));
    const loud = key.soft ? loudShare(v) : 1;
    // A softer note is quieter and darker.
    const tone = node('BiquadFilter', { type: 'lowpass', Q: 0, frequency: clamp((frequencyOf(note) * 6 + 9000 * v) * 2.2, 500, 20000) }), damper = node('Gain');
    chain(tone, damper, busOf(playing));
    const voice = { note, start, end: Infinity, releaseAt: Infinity, damper, sources: [], nodes: [tone, damper], done: false, tau: undamped && note >= undamped ? 0.35 : tau * (note < 48 ? 1.3 : 1) };
    voices.add(voice);
    const parts = [[key.loud, loud], [key.soft, 1 - loud]].filter(([, share]) => share > 0), level = v ** 1.4;

    const begin = () => {
      if (voice.done) return;
      const at = Math.max(start, ctx.currentTime);
      if (at >= voice.end) { finish(voice); return; }
      for (const [recording, share] of parts) {
        const source = node('BufferSource', { buffer: recording.buffer, playbackRate: 2 ** ((note - recording.note) / 12) });
        if (recording.loop) { source.loop = true; source.loopStart = recording.loop[0] / RATE; source.loopEnd = recording.loop[1] / RATE; }
        const part = node('Gain', { gain: recording.gain * share * level });
        chain(source, part, tone);
        voice.sources.push(source); voice.nodes.push(source, part);
        source.onended = () => { if (--voice.left === 0) finish(voice); };
        source.start(at);
        if (voice.end < Infinity) source.stop(voice.end);
      }
      voice.left = voice.sources.length;
    };
    if (parts.every(([r]) => r.buffer)) begin();
    else Promise.all(parts.map(([r]) => decode(r))).then(begin, () => finish(voice));   // the first time: a few milliseconds late
    return voice;
  }
  function noteOff(voice, when = ctx.currentTime) {
    if (voice.standIn) standIn.noteOff(voice.standIn, when); else release(voice, when, voice.tau);
  }
  function stopAll(when = ctx.currentTime) {
    standIn.stopAll(when);
    for (const voice of voices) release(voice, when, 0.03);
  }

  return { noteOn, noteOff, stopAll, setSound, sounding: () => voices.size, playing: () => playing ?? 'stand-in' };
}
