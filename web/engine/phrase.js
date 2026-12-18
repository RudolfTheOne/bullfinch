// Phrase-end states, checked in this order:
//   1. the last chord is the tonic in root position and something left home before → resolved ●
//   2. the last chord leads strongly into the first chord of what comes next:
//        the same section again → loop ↻,  another section → question →
//   3. it ends high (tension ≥ HIGH) without a strong lead → question →
//   4. otherwise → drift …
// "Strong lead" = Lerdahl harmonic attraction ≥ PULL_STRONG, or a cadential root motion
// (fifth down, fourth down, semitone, ♭VII → I) into a stable chord.

import { pc, mod } from './pitch.js';
import { isTonic } from './keys.js';
import { tension, attraction } from './tension.js';

export const PHRASE_STATES = ['resolved', 'loop', 'question', 'drift'];
export const HIGH = 0.4;
export const DEPARTURE = 0.18;
export const PULL_STRONG = 1.4;

export function rootMotion(a, b) {
  const d = mod(pc(b.root) - pc(a.root), 12);
  return { up: d, kind: d === 5 ? 'fifthDown' : d === 7 ? 'fourthDown' : d === 1 || d === 11 ? 'semitone' : d === 2 ? 'stepUp' : d === 0 ? 'same' : 'other' };
}

/**
 * phrase: effective chords of the pass (in order), key: local key,
 * target: { chord, key, kind: 'repeat' | 'next' | 'end' } — first chord of what follows.
 */
export function phraseState(phrase, key, target) {
  if (!phrase.length) return { state: 'drift', reason: 'phrase.empty' };
  const last = phrase[phrase.length - 1];
  const tLast = tension(last, key);
  const departed = phrase.slice(0, -1).some(c => tension(c, key) >= DEPARTURE);
  if (isTonic(last, key) && departed) return { state: 'resolved', reason: 'phrase.why.resolved', tension: tLast };

  let strong = false, pull = 0;
  if (target?.chord) {
    const tKey = target.key || key;
    pull = attraction(last, target.chord, tKey);
    const motion = rootMotion(last, target.chord).kind;
    const stableTarget = tension(target.chord, tKey) < 0.3;
    strong = pull >= PULL_STRONG || (stableTarget && ['fifthDown', 'fourthDown', 'semitone', 'stepUp'].includes(motion));
  }
  if (strong) {
    if (!target || target.kind === 'repeat' || target.kind === 'end')
      return { state: 'loop', reason: 'phrase.why.loop', tension: tLast, pull };
    return { state: 'question', reason: 'phrase.why.questionLead', tension: tLast, pull };
  }
  if (tLast >= HIGH) return { state: 'question', reason: 'phrase.why.questionHigh', tension: tLast, pull };
  return { state: 'drift', reason: 'phrase.why.drift', tension: tLast, pull };
}

export const PHRASE_ICON = { resolved: '●', loop: '↻', question: '→', drift: '…' };
