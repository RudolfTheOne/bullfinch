// piano.js — pure WebAudio synthesized piano (no samples, no dependencies).
//
// Voice architecture (per note):
//   3 partial bands (low 1–2, mid 3–7, high 8+), each one OscillatorNode with a
//   cached PeriodicWave and its own two-stage envelope, so higher partials decay
//   faster. Inharmonicity (f_n = n·f·sqrt(1+B·n²)) is baked into the waves by running
//   the mid/high oscillators at f/K and placing each partial on the nearest K-th
//   harmonic (error <= f/2K). Extra "strings" (2 in mid, 3 in upper range) are
//   detuned copies of the low+mid oscillators, sharing the band gains -> beating.
//   Bands -> velocity lowpass -> damper gain -> stereo pan -> bus.
//   Hammer: shared white-noise buffer through a bandpass with a ~10 ms envelope.
//   Bus -> (dry + mono send to procedural ConvolverNode reverb) -> compressor -> output
//   (master gain) -> soft-clip WaveShaper safety -> destination.

const TWO_PI = Math.PI * 2;
const MAX_VOICES = 40;
const MAX_PARTIAL_HZ = 14000;
const WET = 0.18;
const IR_GAIN = 0.5; // IR is band-limited, so unit energy would be ~+9 dB at piano frequencies

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Inharmonicity coefficient: 0.0006 at E1 falling to 0.0002 at C6 and above.
function inharmonicity(m) {
  const t = clamp((m - 28) / 56, 0, 1);
  return 0.0006 - 0.0004 * t;
}

// Natural (pre-filter) amplitude of partial n for a string of fundamental f.
function partialAmp(n, f, m) {
  const strike = 1 / 7.7; // hammer strike point -> comb-shaped spectrum
  const comb = 0.25 + 0.75 * Math.abs(Math.sin(Math.PI * n * strike));
  const tilt = 0.8 + 0.45 * clamp((m - 28) / 60, 0, 1); // bass spectra are flatter
  let a = comb / Math.pow(n, tilt);
  a /= 1 + Math.pow((n * f) / 7000, 2);
  const fn = n * f;
  if (fn < 120) a *= Math.pow(fn / 120, 0.7); // weak fundamental in the low bass
  return a;
}

const BANDS = [
  [1, 2],
  [3, 7],
  [8, 72],
];

// ---- per-context caches ---------------------------------------------------
const waveCache = new WeakMap(); // ctx -> Map(midi -> [band|null, ...])
const noiseCache = new WeakMap(); // ctx -> AudioBuffer

function getWaves(ctx, m) {
  let map = waveCache.get(ctx);
  if (!map) waveCache.set(ctx, (map = new Map()));
  let entry = map.get(m);
  if (entry) return entry;

  const f = midiToFreq(m);
  const B = inharmonicity(m);
  const s1 = Math.sqrt(1 + B);
  const fmax = Math.min(MAX_PARTIAL_HZ, ctx.sampleRate * 0.45);

  // collect partials per band
  const bandParts = BANDS.map(([a, b]) => {
    const parts = [];
    for (let n = a; n <= b; n++) {
      const ratio = (n * Math.sqrt(1 + B * n * n)) / s1;
      if (ratio * f > fmax) break;
      parts.push([ratio, partialAmp(n, f, m)]);
    }
    return parts;
  });
  let energy = 0;
  for (const parts of bandParts) for (const [, a] of parts) energy += a * a;
  const norm = 1 / Math.sqrt(energy || 1);

  entry = bandParts.map((parts, bi) => {
    if (!parts.length) return null;
    const maxRatio = parts[parts.length - 1][0];
    const K = bi === 0 ? 1 : clamp(Math.floor(320 / maxRatio), 1, 16);
    const size = Math.round(maxRatio * K) + 2;
    const real = new Float32Array(size);
    const imag = new Float32Array(size);
    for (const [ratio, amp] of parts) {
      let h = Math.max(1, Math.round(ratio * K));
      while (h < size - 1 && imag[h] !== 0) h++;
      imag[h] = amp * norm;
    }
    const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
    return { wave, freq: (f * s1) / K };
  });
  map.set(m, entry);
  return entry;
}

function getNoise(ctx) {
  let buf = noiseCache.get(ctx);
  if (buf) return buf;
  const len = Math.floor(ctx.sampleRate * 1.0);
  buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseCache.set(ctx, buf);
  return buf;
}

// Procedural room impulse: decaying stereo noise, progressively low-passed.
function makeImpulse(ctx, seconds = 1.9) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.floor(0.011 * sr);
  const rt60 = seconds * 0.95;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let seed = ch ? 0x9e3779b9 : 0x2545f491;
    const rand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return ((seed >>> 0) / 4294967296) * 2 - 1;
    };
    let lp1 = 0;
    let lp2 = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      const fc = 700 + 6500 * Math.exp(-t / 0.12);
      const a = 1 - Math.exp((-TWO_PI * fc) / sr);
      lp1 += a * (rand() - lp1);
      lp2 += a * (lp1 - lp2);
      const env = Math.exp((-6.9 * t) / rt60) * Math.min(1, t / 0.006);
      d[i] = lp2 * env;
    }
    // unit energy per channel (we do our own normalisation, see IR_GAIN)
    let e = 0;
    for (let i = 0; i < len; i++) e += d[i] * d[i];
    const k = IR_GAIN / Math.sqrt(e || 1);
    for (let i = 0; i < len; i++) d[i] *= k;
  }
  return buf;
}

function softClipCurve() {
  const n = 2049;
  const c = new Float32Array(n);
  const knee = 0.8;
  const room = 0.18;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + room * Math.tanh((a - knee) / room);
    c[i] = Math.sign(x) * y;
  }
  return c;
}

export function createPiano(ctx, { destination = ctx.destination, volume = 0.8 } = {}) {
  // ---- master chain ----
  const output = ctx.createGain();
  output.gain.value = clamp(volume, 0, 1);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.18;

  const bus = ctx.createGain();
  const send = ctx.createGain();
  send.channelCount = 1;
  send.channelCountMode = 'explicit';
  send.channelInterpretation = 'speakers';
  send.gain.value = WET;
  const convolver = ctx.createConvolver();
  convolver.normalize = false;
  convolver.buffer = makeImpulse(ctx);

  bus.connect(limiter);
  bus.connect(send);
  send.connect(convolver);
  convolver.connect(limiter);
  limiter.connect(output);
  // final safety: transparent below 0.8, soft knee above, ceiling ~0.95 (any volume)
  const safety = ctx.createWaveShaper();
  safety.curve = softClipCurve();
  output.connect(safety);
  safety.connect(destination);

  const noiseBuf = getNoise(ctx);

  /** @type {Map<number, object>} */
  const voices = new Map();
  let nextId = 1;

  function finish(vo) {
    if (vo.done) return;
    vo.done = true;
    for (const n of vo.nodes) {
      try { n.disconnect(); } catch (_) { /* ignore */ }
    }
    vo.sources.length = 0;
    vo.nodes.length = 0;
    voices.delete(vo.id);
  }

  function release(vo, when, tau) {
    if (vo.done) return;
    when = Math.max(when, ctx.currentTime);
    if (when >= vo.releaseAt && tau >= vo.releaseTau) return;
    const g = vo.damper.gain;
    if (when < vo.releaseAt) g.cancelScheduledValues(when);
    g.setTargetAtTime(0, when, tau);
    vo.releaseAt = Math.min(vo.releaseAt, when);
    vo.releaseTau = Math.min(vo.releaseTau, tau);
    const end = Math.max(when + tau * 9 + 0.02, vo.start + 0.01);
    if (end < vo.end) {
      vo.end = end;
      for (const s of vo.sources) {
        if (end < s.end) {
          s.end = end;
          try { s.node.stop(end); } catch (_) { /* some engines refuse a 2nd stop */ }
        }
      }
    }
  }

  function noteOn(midi, velocity = 0.8, when = ctx.currentTime) {
    const m = Math.round(clamp(midi, 21, 108));
    const v = clamp(velocity, 0.02, 1);
    const t = Math.max(when, ctx.currentTime);

    // re-strike of the same key: damp the previous voice quickly
    for (const vo of voices.values()) {
      if (vo.midi === m && !vo.stolen && vo.start <= t && vo.end > t) release(vo, t, 0.05);
    }
    // polyphony cap: steal oldest voices still sounding at t
    let live = 0;
    for (const vo of voices.values()) if (!vo.stolen && vo.end > t) live++;
    while (live >= MAX_VOICES) {
      let oldest = null;
      for (const vo of voices.values()) {
        if (!vo.stolen && vo.end > t && (!oldest || vo.start < oldest.start)) oldest = vo;
      }
      if (!oldest) break;
      oldest.stolen = true;
      release(oldest, t, 0.008);
      live--;
    }

    const f = midiToFreq(m);
    const waves = getWaves(ctx, m);
    const D = Math.pow(2, -(m - 60) / 24); // decay scale: C2 = 2, C4 = 1, C6 = 0.5
    const level = 0.15 * Math.pow(v, 1.6);
    const nStrings = m < 34 ? 1 : m < 48 ? 2 : 3;
    const attack = 0.0015 + 0.004 * (1 - v) + 0.0015 * clamp(D - 1, 0, 1);

    const vo = {
      id: nextId++, midi: m, start: t, end: t, sources: [], nodes: [],
      damper: null, releaseAt: Infinity, releaseTau: Infinity,
      damperTau: m >= 89 ? 0.35 : clamp(0.022 + 0.012 * D, 0.022, 0.048),
      stolen: false, done: false,
    };

    // tone shaping: velocity -> brightness, darkening over time
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0;
    const fc0 = clamp(f * (2.5 + 22 * v * v) + 400 + 2500 * v, 300, 18000);
    lp.frequency.value = fc0; // static: automating a biquad is costly (per-sample coefficients)

    const damper = ctx.createGain();
    damper.gain.value = 1;
    vo.damper = damper;
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp((m - 60) / 36, -1, 1) * 0.35;
    lp.connect(damper);
    damper.connect(pan);
    pan.connect(bus);
    vo.nodes.push(lp, damper, pan);

    // band envelopes: [peak, sustain fraction, tau1, tau2]
    const bandEnv = [
      [1.0, 0.42, 0.3 * D, Math.min(9, 3.2 * Math.pow(D, 1.3))],
      [0.4 + 0.6 * v, 0.3, 0.18 * D, Math.min(5, 1.3 * Math.pow(D, 1.2))],
      [Math.pow(v, 1.3), 0.15, 0.06 * Math.pow(D, 0.7), Math.min(2, 0.45 * D)],
    ];
    const detunes = [0, 0.6 + Math.random() * 1.0, -(0.4 + Math.random() * 1.0)];

    let naturalEnd = t + 0.2;
    waves.forEach((w, bi) => {
      if (!w) return;
      const [peak, sus, tau1, tau2] = bandEnv[bi];
      const strings = bi < 2 ? nStrings : 1;
      const g = ctx.createGain();
      const p = (level * peak) / Math.sqrt(strings) / (strings > 1 ? 1.25 : 1);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(p, t + attack);
      g.gain.setTargetAtTime(p * sus, t + attack, tau1);
      g.gain.setTargetAtTime(0, t + attack + 2.5 * tau1, tau2);
      g.connect(lp);
      vo.nodes.push(g);
      const end = t + attack + 2.5 * tau1 + 6.5 * tau2 + 0.05;
      naturalEnd = Math.max(naturalEnd, end);
      for (let s = 0; s < strings; s++) {
        const o = ctx.createOscillator();
        o.setPeriodicWave(w.wave);
        o.frequency.value = w.freq;
        o.detune.value = detunes[s];
        o.connect(g);
        o.start(t);
        o.stop(end);
        vo.sources.push({ node: o, end });
        vo.nodes.push(o);
      }
    });
    vo.end = naturalEnd;

    // hammer noise
    const nz = ctx.createBufferSource();
    nz.buffer = noiseBuf;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = clamp(f * 3 + 900 + 2600 * v, 500, 7500);
    nf.Q.value = 0.6;
    const ng = ctx.createGain();
    const nPeak = level * (0.35 + 0.45 * v);
    const nTau = 0.004 + 0.008 * (1 - v);
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(nPeak, t + 0.0008);
    ng.gain.setTargetAtTime(0, t + 0.0008, nTau);
    nz.connect(nf);
    nf.connect(ng);
    ng.connect(damper);
    const nEnd = t + 0.0008 + nTau * 10;
    nz.start(t, Math.random() * 0.8);
    nz.stop(nEnd);
    vo.sources.push({ node: nz, end: nEnd });
    vo.nodes.push(nz, nf, ng);

    // cleanup once every source of the voice has ended
    let pending = vo.sources.length;
    const onEnded = () => {
      if (--pending === 0) finish(vo);
    };
    for (const s of vo.sources) s.node.onended = onEnded;

    voices.set(vo.id, vo);
    return vo.id;
  }

  function noteOff(voiceId, when = ctx.currentTime) {
    const vo = voices.get(voiceId);
    if (vo) release(vo, when, vo.damperTau);
  }

  function playNotes(midis, { when = ctx.currentTime, duration = 1.5, velocity = 0.75, velocities = null, strum = 0.012 } = {}) {
    const items = midis
      .map((m, i) => ({ m, v: velocities && velocities[i] != null ? velocities[i] : velocity }))
      .sort((a, b) => a.m - b.m);
    const n = items.length;
    const t0 = Math.max(when, ctx.currentTime);
    const ids = items.map((it, i) => {
      let v = it.v;
      if (n > 1 && i === 0) v *= 1.1; // bass a touch louder
      else if (n > 2 && i === n - 1) v *= 1.07; // melody (top) a touch louder
      else if (n > 2) v *= 0.96;
      v *= 1 + (Math.random() - 0.5) * 0.04; // humanize
      const ts = t0 + i * strum;
      const id = noteOn(it.m, clamp(v, 0.02, 1), ts);
      noteOff(id, Math.max(ts + 0.03, t0 + duration + Math.random() * 0.006));
      return id;
    });
    return {
      stop(at = ctx.currentTime) {
        for (const id of ids) noteOff(id, at);
      },
    };
  }

  function stopAll(when = ctx.currentTime) {
    for (const vo of [...voices.values()]) release(vo, when, 0.012);
  }

  function setVolume(v) {
    output.gain.setTargetAtTime(clamp(v, 0, 1), ctx.currentTime, 0.02);
  }

  return { output, noteOn, noteOff, playNotes, stopAll, setVolume };
}
