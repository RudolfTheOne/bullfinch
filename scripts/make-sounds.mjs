// Makes the recordings behind the two built-in sounds: node scripts/make-sounds.mjs [piano | warm-keys]
// Needs ffmpeg with libvorbis and, for the piano, about 90 MB of downloads (kept in build/sounds). The results are in
// git, so nobody has to run this to build Bullfinch.
//
// web/sounds/piano.bin      Salamander Grand Piano (Yamaha C5) by Alexander Holm, CC BY 3.0: every third key, a
//                           soft and a loud layer; trimmed, shortened, made equally loud and packed as Ogg Vorbis
// web/sounds/warm-keys.bin  Bullfinch's own synthesizer, computed below: every third key, with a loop
//
// A pack: the length of the header (uint32, little-endian), the header (JSON), then the Ogg files one after another.
// Header: { rate, samples: [{ note, layer, gain, frames, offset, bytes, loop?: [from, to] }] }, offsets counted from
// the end of the header, loop in frames. layer 0 = soft, 1 = loud. The plugin (src/Instrument.cpp) and the browser
// (web/audio/instrument.js) read the same files.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), WORK = join(ROOT, 'build', 'sounds'), OUT = join(ROOT, 'web', 'sounds');
const SOURCE = 'https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/3382bf9496bba2486f5ab0de55a264d1dfc38404/Samples/';
const RATE = 44100, KEYS = Array.from({ length: 30 }, (_, i) => 21 + 3 * i);
const db = x => 20 * Math.log10(x);
const peakOf = x => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
const rms = (x, from, to) => { let e = 0, n = 0; for (let j = 2 * Math.round(from * RATE); j < Math.min(x.length, 2 * Math.round(to * RATE)); j++, n++) e += x[j] ** 2; return Math.sqrt(e / Math.max(1, n)); };

/** Through files: with several ffmpegs started at once, one can wait for ever for the end of a pipe. */
function encode(x, quality, name) {
  const from = join(WORK, name + '.f32'), to = join(WORK, name + '.ogg');
  writeFileSync(from, Buffer.from(x.buffer, x.byteOffset, x.byteLength));
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', from, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
    '-c:a', 'libvorbis', '-q:a', String(quality), to], { stdio: 'ignore', timeout: 20000 });
  const ogg = readFileSync(to);
  rmSync(from); rmSync(to);
  return ogg;
}

// ------------------------------------------------------------------ the piano
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const fileOf = (note, layer) => `${NAMES[note % 12]}${Math.floor(note / 12) - 1}v${layer}.flac`;

/** The recording without anything below about 20 Hz. */
function decode(file) {
  const raw = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', file, '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28, timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] });
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), R = 1 - 2 * Math.PI * 18 / RATE;
  for (let c = 0; c < 2; c++) { let lx = 0, ly = 0; for (let j = c; j < x.length; j += 2) { const v = x[j]; ly = v - lx + R * ly; lx = v; x[j] = ly; } }
  return x;
}

/** From the frame `start` (which may lie before the recording) to where the note has died away, with soft ends. */
function cut(x, start, below, longest) {
  const at = j => (j < 0 || j >= x.length ? 0 : x[j]), frames = Math.floor(x.length / 2) - start, step = Math.round(0.1 * RATE);
  const level = i => { let e = 0; for (let j = 2 * (start + i); j < 2 * (start + i + step); j++) e += at(j) ** 2; return Math.sqrt(e / (2 * step)); };
  let top = 0, last = 0;
  for (let i = 0; i + step < frames; i += step) { const l = level(i); top = Math.max(top, l); if (l > top * 10 ** (-below / 20)) last = i + step; }
  const len = Math.min(frames, Math.round(longest * RATE), Math.max(last, Math.round(1.2 * RATE))), y = new Float32Array(2 * len), out = Math.min(1.5 * RATE, len / 3);
  for (let i = 0; i < len; i++) { const w = Math.min(1, i / 40) * Math.min(1, (len - i) / out); y[2 * i] = at(2 * (start + i)) * w; y[2 * i + 1] = at(2 * (start + i) + 1) * w; }
  return y;
}

/**
 * Where the soft recording has to start so that its strings swing together with the loud one's: between the two
 * layers both sound at once, and out of step they would cancel each other.
 */
function aligned(loud, from, soft) {
  const mono = (x, start, n) => Float32Array.from({ length: n }, (_, i) => (x[2 * (start + i)] ?? 0) + (x[2 * (start + i) + 1] ?? 0));
  const n = Math.round(0.35 * RATE), reach = Math.round(0.03 * RATE), a = mono(loud, from, n), first = onset(soft) - reach, b = mono(soft, first, n + 2 * reach);
  let best = -1, at = 0;
  for (let lag = 0; lag <= 2 * reach; lag++) {
    let c = 0, e = 0;
    for (let i = 0; i < n; i += 2) { c += a[i] * b[i + lag]; e += b[i + lag] ** 2; }
    if (c / Math.sqrt(e) > best) { best = c / Math.sqrt(e); at = lag; }
  }
  return { start: first + at, likeness: best / Math.sqrt(a.reduce((s, v, i) => s + (i % 2 ? 0 : v * v), 0)) };
}
function onset(x) {
  const th = peakOf(x) * 0.012;
  let i = 0;
  while (Math.abs(x[2 * i]) < th && Math.abs(x[2 * i + 1]) < th) i++;
  return Math.max(0, i - 60);
}

function pianoKey(note) {
  const [soft, loud] = [5, 11].map(v => decode(join(WORK, fileOf(note, v)))), from = onset(loud), { start, likeness } = aligned(loud, from, soft);
  const top = cut(loud, from, 52, 10), low = cut(soft, start, 44, 8);
  const match = rms(top, 0.02, 0.6) / rms(low, 0.02, 0.6);   // as loud as the loud layer; how hard a key is struck is the player's part
  for (let j = 0; j < low.length; j++) low[j] *= match;
  return { layers: [low, top], report: `alike ${likeness.toFixed(2)}, soft raised ${db(match).toFixed(1)} dB, level ${db(rms(top, 0.02, 0.6)).toFixed(1)}` };
}

// ------------------------------------------------------------------ warm keys
// Two detuned saws, a pulse and a triangle through a four-pole low-pass that opens at the start and closes softly.
// Left and right are two voices, slightly different. From `settled` on everything repeats after `loop` seconds:
// every oscillator and every slow movement goes round a whole number of times, so the loop has no seam to hide.
const SETTLED = 3.2;
const P = { osc: [['saw', -3.5, 0.6], ['saw', 3.5, 0.6], ['pulse', 0, 0.75]], tri: 0.9, cut: 520, track: 0.45, env: 2.1, ta: 0.004, td: 0.55, keep: 0.75, attack: 0.007, sus: 0.72, tdA: 1.1, res: 0.45, drive: 1.5 };
const random = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };

function warmKey(m) {
  const SR = RATE * 4, f = 440 * 2 ** ((m - 69) / 12);
  const loopFrames = Math.round(RATE * Math.min(9, Math.max(3, 1 / (f * (2 ** (3.5 / 1200) - 1))))), L = loopFrames / RATE;
  const whole = hz => Math.max(1, Math.round(hz * L)) / L;
  const from = Math.round(SETTLED * RATE), frames = from + loopFrames, n = (frames + 512) * 4, chs = [], T = 48, h = [];
  let sum = 0;
  for (let i = -T; i <= T; i++) { const z = i * 0.23, v = (i ? Math.sin(Math.PI * z) / (Math.PI * z) : 1) * (0.5 + 0.5 * Math.cos(Math.PI * i / (T + 1))); h.push(v); sum += v; }
  for (let ch = 0; ch < 2; ch++) {
    const r = random(m * 31 + ch * 7 + 6);
    const os = P.osc.map(([k, c, g], pi) => ({ k, g, ph: (pi * 0.03 + ch * 0.02) % 1, f: whole(f * 2 ** ((c * (ch ? -1 : 1) + (r() - 0.5) * 1.5) / 1200)), rate: whole(0.1 + r() * 0.35), p0: r() * 6.28, pw: 0.42 + r() * 0.08 }));
    // The pitch drifts by up to 1.6 cents. As a sine of the phase itself, not of the frequency, it closes exactly.
    for (const o of os) o.depth = o.f * (2 ** (1.6 / 1200) - 1) / (2 * Math.PI * o.rate);
    const wobble = whole(1.3 / (2 * Math.PI)), spread = (r() - 0.5) * 0.12, y = new Float32Array(n);
    const rest = t => (t >= SETTLED ? 0 : t < 2 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (t - 2) / (SETTLED - 2)));   // what is left of the start is gone at the loop
    let s1 = 0, s2 = 0, s3 = 0, s4 = 0, g = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let x = 0, tph = 0;
      for (const o of os) {
        if (i % 64 === 0) o.shift = [0, 64].map(k => o.depth * (Math.cos(o.p0) - Math.cos(2 * Math.PI * o.rate * (i + k) / SR + o.p0)));
        const inc = o.f / SR + (o.shift[1] - o.shift[0]) / 64;
        let ph = (o.ph + o.f * t + o.shift[0] + (o.shift[1] - o.shift[0]) * (i % 64) / 64) % 1; if (ph < 0) ph += 1;
        if (o.k === 'saw') x += o.g * (2 * ph - 1 - blep(ph, inc));
        else { const q = (ph + o.pw) % 1; x += o.g * ((2 * ph - 1 - blep(ph, inc)) - (2 * q - 1 - blep(q, inc))); tph = (ph + 0.25) % 1; }
      }
      x = x * 0.3 + (4 * Math.abs(tph - 0.5) - 1) * P.tri * 0.3;
      if (i % 16 === 0) {
        const e = t < P.ta ? t / P.ta : P.keep / P.env + (1 - P.keep / P.env) * Math.exp(-(t - P.ta) / P.td) * rest(t);
        const c = Math.min(12000, P.cut * 2 ** (P.track * (m - 48) / 12 + P.env * e + spread + 0.06 * Math.sin(2 * Math.PI * wobble * t + ch)));
        g = Math.tan(Math.PI * c / SR); g = g / (1 + g);
      }
      const u = Math.tanh(P.drive * (x - P.res * 4 * 0.5 * (s4 - 0.5 * x))) / P.drive;
      s1 += g * (u - s1); s2 += g * (s1 - s2); s3 += g * (s2 - s3); s4 += g * (s3 - s4);
      y[i] = Math.tanh(1.2 * s4 * 1.6) * (1 - Math.exp(-t / P.attack * 2.2)) * (P.sus + (1 - P.sus) * Math.exp(-t / P.tdA) * rest(t)) / 1.2;
    }
    const out = new Float32Array(frames + 256);
    for (let i = 0; i < out.length; i++) { let v = 0; for (let k = -T; k <= T; k++) { const j = i * 4 + k; if (j >= 0 && j < n) v += y[j] * h[k + T]; } out[i] = v / sum; }
    chs.push(out);
  }
  const x = new Float32Array(2 * chs[0].length);
  for (let i = 0; i < chs[0].length; i++) { x[2 * i] = chs[0][i] * 0.6 + chs[1][i] * 0.4; x[2 * i + 1] = chs[1][i] * 0.6 + chs[0][i] * 0.4; }
  const lx = [0, 0], ly = [0, 0], R = 1 - 2 * Math.PI * 18 / RATE;   // nothing below about 20 Hz, as for the piano
  for (let j = 0; j < x.length; j++) { const c = j % 2, v = x[j]; ly[c] = v - lx[c] + R * ly[c]; lx[c] = v; x[j] = ly[c]; }
  const level = 0.1 * 2 ** (-(m - 57) / 60) / rms(x, 0, 3);
  for (let j = 0; j < x.length; j++) x[j] *= level * Math.min(1, (j >> 1) / 40);
  let seam = 0;
  for (let j = 0; j < 400; j++) seam = Math.max(seam, Math.abs(x[2 * from + j] - x[2 * frames + j]));
  return { layers: [null, x], loop: [from, frames], report: `loop ${L.toFixed(2)} s, off by ${db(seam / peakOf(x)).toFixed(0)} dB at the seam` };
}

// ------------------------------------------------------------------ packing
// What the two sounds are measured by: the loudest peak of the keys they were chosen by, on the page with the samples
// to listen to. Louder or quieter keys outside that range keep their own level.
const SOUNDS = {
  piano: { key: pianoKey, quality: [3, 4], measured: [36, 78] },
  'warm-keys': { key: warmKey, quality: [4, 4], measured: [33, 78] },
};

if (!isMainThread) {
  parentPort.on('message', note => {
    const { layers, loop, report } = SOUNDS[workerData].key(note);
    const samples = layers.map((x, layer) => {
      if (!x) return null;
      const peak = peakOf(x), y = x.map(v => v * 0.85 / peak);
      return { note, layer, peak, frames: x.length / 2, loop, ogg: encode(y, SOUNDS[workerData].quality[layer], `${workerData}-${note}-${layer}`) };
    }).filter(Boolean);
    parentPort.postMessage({ samples, report: `${note}: ${report}` });
  });
} else {
  mkdirSync(WORK, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  for (const id of process.argv[2] ? [process.argv[2]] : Object.keys(SOUNDS)) {
    if (id === 'piano') await Promise.all(KEYS.flatMap(k => [5, 11].map(v => fileOf(k, v))).filter(f => !existsSync(join(WORK, f))).map(async f => {
      const r = await fetch(SOURCE + encodeURIComponent(f));
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      writeFileSync(join(WORK, f), Buffer.from(await r.arrayBuffer()));
    }));
    const waiting = [...KEYS], done = [];
    await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, () => new Promise((resolve, reject) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: id });
      const next = () => { if (waiting.length) w.postMessage(waiting.pop()); else w.terminate().then(resolve); };
      w.on('error', reject);
      w.on('message', m => { done.push(m); next(); });
      next();
    })));
    done.sort((a, b) => a.samples[0].note - b.samples[0].note);
    const all = done.flatMap(d => d.samples), [lo, hi] = SOUNDS[id].measured;
    const reference = Math.max(...all.filter(s => s.layer === 1 && s.note >= lo && s.note <= hi).map(s => s.peak));
    let offset = 0;
    // 0.85 is taken by the recording itself, so the gain only says how much quieter this key is than the loudest.
    const samples = all.map(s => { const o = { note: s.note, layer: s.layer, gain: +(s.peak / reference).toFixed(5), frames: s.frames, offset, bytes: s.ogg.length, ...(s.loop && { loop: s.loop }) }; offset += s.ogg.length; return o; });
    const header = Buffer.from(JSON.stringify({ rate: RATE, samples })), length = Buffer.alloc(4);
    length.writeUInt32LE(header.length);
    writeFileSync(join(OUT, id + '.bin'), Buffer.concat([length, header, ...all.map(s => s.ogg)]));
    console.log(done.map(d => d.report).join('\n'));
    console.log(`${id}: ${samples.length} recordings, ${(offset / 1e6).toFixed(2)} MB, ${Math.round(all.reduce((a, s) => a + s.frames, 0) / RATE)} s, peak ${reference.toFixed(4)}`);
  }
}
