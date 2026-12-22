// Turns the song into what the stage, piano roll and section map draw. No DOM here.

import { voiceSong, passRefs, sectionExits, chordInfo, eff } from '../engine/song.js';
import { analyze, isTonic, keyName, tonicChord } from '../engine/keys.js';
import { chordSymbol, chordTones } from '../engine/chords.js';
import { pc } from '../engine/pitch.js';
import { entryOf, keyLift } from '../engine/modulation.js';
import { tension } from '../engine/tension.js';
import { brightness, brightnessToZ } from '../engine/brightness.js';
import { sectionName } from './names.js';

function node(chord, s, voicing, part, idx, startBeat) {
  const info = chordInfo(chord, s);
  const an = analyze(info.eff, s.key);
  const spell = new Map();
  for (const t of chordTones(info.eff)) spell.set(pc(t), t);
  if (info.eff.bass) spell.set(pc(info.eff.bass), info.eff.bass);
  return {
    chord, eff: info.eff, name: chordSymbol(info.eff), written: chordSymbol(chord), roman: an.label, kind: an.kind,
    tension: info.tension, z: info.z, brightness: info.brightness, dramatic: info.dramatic,
    sus: ['sus', 'sus'].includes(qFamily(info.eff.q)), outOfKey: !an.diatonic, home: isTonic(info.eff, s.key) || (pc(info.eff.root) === pc(s.key.tonic) && info.tension < 0.12),
    tex: info.eff.texLevel ?? 0, voicing, part, idx, startBeat, beats: chord.beats, spell, bridge: chord.role === 'bridge',
  };
}
import { QUALITIES } from '../engine/chords.js';
function qFamily(q) { return QUALITIES[q].family; }

/** Everything the stage needs for section si. */
export function sectionView(song, si, voiced = voiceSong(song)) {
  const s = song.sections[si];
  const v = voiced[si];
  const body = [];
  let beat = 0;
  s.chords.forEach((c, i) => { body.push(node(c, s, v.body[i], 'body', i, beat)); beat += c.beats; });
  const bodyBeats = beat;
  // Bridge chords (modulation) are named by their function in the key they lead to.
  const nextSec = song.sections[si + 1];
  if (nextSec) for (const n of body) if (n.bridge) n.roman = analyze(n.eff, nextSec.key).label + ' → ' + keyName(nextSec.key);
  const totalBeats = bodyBeats;
  const exits = s.chords.length ? sectionExits(song, si) : [];
  const home = song.sections[0].key;
  const lift = keyLift(home, s.key);
  const prev = song.sections[si - 1] || null, next = song.sections[si + 1] || null;
  // Where a port leads into a section: which one, and the keys on both sides. A last pass split off only goes on.
  const joinAt = i => song.sections[i] && i > 0 && entryOf(song, i) === i ? { si: i, from: song.sections[i - 1].key, to: song.sections[i].key } : null;
  const portOf = (sec, which) => {
    if (!sec) return null;
    const c = which === 'last' ? sec.chords[sec.chords.length - 1] : sec.chords[0];
    if (!c) return null;
    const e = eff(c, sec);
    // Position is measured in the current section's key so the port sits where it sounds from here.
    const t = tension(e, s.key), z = brightnessToZ(brightness(e, s.key), s.key);
    return { name: chordSymbol(e), roman: analyze(e, sec.key).label, kind: sec.kind, secName: sectionName(song, song.sections.indexOf(sec)), z, tension: t, key: sec.key, liftDelta: keyLift(home, sec.key) - lift, join: joinAt(which === 'last' ? si : si + 1) };
  };
  return {
    section: s, si, body, bodyBeats, totalBeats, exits, lift, homeKey: home,
    keyLabel: keyName(s.key), homeLabel: keyName(home), tonicName: chordSymbol(tonicChord(s.key)),
    prevPort: portOf(prev, 'last'), nextPort: portOf(next, 'first'),
    lastVoicing: v.last,
  };
}

/** Mini curve data for a section card. */
export function sectionSummary(song, si) {
  const s = song.sections[si];
  const refs = passRefs(s);
  return refs.map(r => { const i = chordInfo(r.chord, s); return { t: i.tension, z: i.z, beats: r.chord.beats }; });
}

/** Nodes of the section with their neighbours (prevNode / nextNode), for the piano roll. */
export function stageNodes(view) {
  const b = view.body;
  return b.map((n, i) => ({ ...n, prevNode: b[i - 1] || null, nextNode: b[i + 1] || null }));
}
