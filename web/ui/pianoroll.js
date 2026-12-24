// Mini piano roll under the stage: the real notes of every chord, the bass in its own lane,
// anchors (held notes) joined across chord boundaries, and the voice-leading moves.
// Its x axis matches the front edge of the stage floor, so both scroll together.

import { colors, atmosphere, rgba } from './colors.js';
import { midiName } from '../engine/pitch.js';
import { alignVoices, hasParallelOuter } from '../engine/voicing.js';
import { t } from '../i18n/strings.js';
import { theme } from './theme.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f = n => n.toFixed(1);

/** The mark of the playing position, on its own so that it can move without the rest. */
export function rollPlayhead(g, beat) {
  const x = f(g.ox + beat * g.ppb);
  return `<line x1="${x}" y1="0" x2="${x}" y2="100%" stroke="#fff" stroke-width="1.5" opacity="0.7"/>`;
}

export const SEMITONE = 6.4;
const HEAD = 22, TOP = HEAD + 12, UNDER = 52;   // px; UNDER = the bass lane and the space around it
/** Height of the drawing for upper voices between two MIDI notes. */
const heightFor = (low, high) => TOP + (high - low + 2) * SEMITONE + UNDER;
// Room above and below the notes for moving one there by hand: a few semitones, and none beyond F3 and F5, so that
// the roll does not grow with every note moved.
const ABOVE = 5, BELOW = 2, LOW = 53, HIGH = 77;
const withRoom = ups => {
  const low = Math.min(...ups), high = Math.max(...ups);
  return { low: Math.min(low, Math.max(low - BELOW, LOW)), high: Math.max(high, Math.min(high + ABOVE, HIGH)) };
};
/** The lowest and highest row of the drawing. */
export function rollRange(voicings) {
  const { low, high } = withRoom(voicings.flatMap(v => v?.upper ?? []));
  return { lo: low - 1, hi: high + 1 };
}
/** Enough for every section of the song, so that the stage above does not jump from one to the next. */
export function rollHeight(voiced) {
  const ups = voiced.flatMap(v => v.body.flatMap(x => x.upper));
  // In steps of three semitones: a chord replaced by its neighbour should not move everything either.
  if (!ups.length) return 70;
  const { low, high } = withRoom(ups);
  return heightFor(0, Math.ceil((high - low) / 3) * 3);
}

/**
 * nodes: stage-order nodes with prevNode/nextNode (view-model stageNodes); g: stage geometry (ox, ppb, width);
 * drag: the note being moved (note-drag.js), drawn where it is now, with the places it can go to.
 */
export function renderRoll({ nodes, g, sel, playing, playBeat, drag = null }) {
  const voicingOf = n => n && (drag?.idx === n.idx ? drag.voicing : n.voicing);
  const c = colors();
  const W = g.width;
  // Neutral blocks: only the selected chord and a small dot per chord carry colour.
  const ink = c.anchor;
  const bg = theme().scene.floorSide;
  const laneCol = '#95928d';
  const ups = nodes.flatMap(n => n.voicing ? n.voicing.upper : []);
  if (!ups.length) {
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="70" class="roll-svg"><rect width="${W}" height="70" fill="${bg}"/><text x="${g.ox}" y="40" class="roll-lane" style="text-anchor:start">${esc(t('roll.empty'))}</text></svg>`, anchors: 0 };
  }
  const { lo, hi } = drag?.range ?? rollRange(nodes.map(n => n.voicing));
  const semi = SEMITONE, noteH = 10;
  const head = HEAD, top = TOP;
  const bot = top + (hi - lo) * semi;
  const bassY = bot + 22, bassH = 22;
  const H = heightFor(lo + 1, hi - 1);
  const yOf = m => bot - (m - lo) * semi;
  const x = beat => g.ox + beat * g.ppb;
  let s = `<rect x="0" y="0" width="${W}" height="${H}" fill="${bg}" data-act="bg"/>`;
  s += `<rect x="0" y="0" width="${W}" height="${head}" fill="rgba(255,255,255,0.03)"/>`;
  // Keyboard rows: black keys shaded, every C labelled.
  for (let m = lo; m <= hi; m++) {
    if ([1, 3, 6, 8, 10].includes(m % 12)) s += `<rect x="${g.ox - 34}" y="${f(yOf(m) - semi / 2)}" width="${W}" height="${f(semi)}" fill="rgba(255,255,255,0.022)"/>`;
    if (m % 12 === 0) s += `<line x1="${g.ox - 34}" y1="${f(yOf(m) + semi / 2)}" x2="${W}" y2="${f(yOf(m) + semi / 2)}" stroke="rgba(255,255,255,0.06)"/><text x="${g.ox - 8}" y="${f(yOf(m) + 3)}" class="roll-lane">C${Math.floor(m / 12) - 1}</text>`;
  }
  s += `<line x1="0" y1="${bassY - 8}" x2="${W}" y2="${bassY - 8}" stroke="${rgba(laneCol, 0.25)}" stroke-dasharray="4 4"/>`;
  s += `<text x="${g.ox - 44}" y="${top + 4}" class="roll-lane">${esc(t('roll.upper'))}</text>`;
  s += `<text x="${g.ox - 44}" y="${bassY + 15}" class="roll-lane" fill="${laneCol}">${esc(t('roll.bass'))}</text>`;
  let anchors = 0;
  const bridges = [];
  nodes.forEach((n, i) => {
    const x0 = x(n.startBeat), x1 = x(n.startBeat + n.beats);
    const isSel = sel && sel.part === n.part && sel.idx === n.idx;
    const isPlay = playing && playing.part === n.part && playing.idx === n.idx;
    const chordCol = atmosphere(n.z);
    const held = drag?.idx === n.idx, own = held ? drag.moved || n.chord.voicing?.locked : n.chord.voicing?.locked;
    const col = isSel || held ? chordCol : ink;
    s += `<g data-act="chord" data-part="${n.part}" data-idx="${n.idx}">`;
    s += `<rect x="${f(x0)}" y="0" width="${f(x1 - x0)}" height="${H}" fill="${isPlay ? 'rgba(255,255,255,0.08)' : isSel ? 'rgba(255,255,255,0.045)' : 'transparent'}"/>`;
    s += `<line x1="${f(x0)}" y1="0" x2="${f(x0)}" y2="${H}" stroke="rgba(255,255,255,${n.startBeat % 4 === 0 ? 0.12 : 0.05})"/>`;
    s += `<rect x="${f(x0 + 2)}" y="3" width="${f(x1 - x0 - 4)}" height="${head - 6}" rx="4" fill="${rgba(col, isSel ? 0.3 : 0.04)}" stroke="${isSel ? '#fff' : rgba(col, 0.16)}"/>`;
    const narrow = x1 - x0 < 64, clip = `roll-name-${n.idx}`;
    if (!narrow) s += `<rect x="${f(x0 + 8)}" y="${f(head / 2 - 3.5)}" width="7" height="7" rx="1.5" transform="rotate(45 ${f(x0 + 11.5)} ${f(head / 2)})" fill="${chordCol}"/>`;
    s += `<clipPath id="${clip}"><rect x="${f(x0 + 2)}" y="0" width="${f(Math.max(0, x1 - x0 - (own ? 24 : 4)))}" height="${head}"/></clipPath><text x="${f(x0 + (narrow ? 6 : 20))}" y="${head - 7}" clip-path="url(#${clip})" class="roll-chord${narrow ? ' narrow' : ''}">${esc(n.name)}</text></g>`;
    if (own && !held) s += `<g data-release="${n.idx}" class="roll-release" data-tip="${esc(t('roll.releaseTip'))}"><rect x="${f(x1 - 21)}" y="5" width="16" height="${head - 10}" rx="3" fill="${rgba(c.resolved, 0.25)}"/><text x="${f(x1 - 13)}" y="${head - 7}" text-anchor="middle" fill="${c.resolved}">↺</text></g>`;
    const v = voicingOf(n);
    if (!v) return;
    const next = voicingOf(n.nextNode);
    const prev = voicingOf(n.prevNode);
    const nextAdj = !!n.nextNode;
    const bw = x1 - x0 - 8;
    s += `<g data-act="chord" data-part="${n.part}" data-idx="${n.idx}">`;
    // Bass in its own lane.
    const bassCol = isSel ? chordCol : ink;
    s += `<rect x="${f(x0 + 4)}" y="${bassY}" width="${f(bw)}" height="${bassH - 4}" rx="4" fill="${rgba(bassCol, isSel ? 0.1 : 0.05)}" stroke="${rgba(bassCol, isSel ? 0.55 : 0.3)}" stroke-width="1"/>`;
    s += `<text x="${f(x0 + 10)}" y="${bassY + 13}" class="roll-note" fill="#d9d4ca">${esc(midiName(v.bass, n.spell))}</text>`;
    if (held) for (const m of drag.places) s += `<rect x="${f(x0 + 4)}" y="${f(yOf(m) - noteH / 2)}" width="${f(bw)}" height="${noteH}" rx="3" fill="${rgba(chordCol, 0.06)}" stroke="${rgba(chordCol, 0.6)}" stroke-dasharray="3 3"/>`;
    // Upper voices: colour of the chord; a held note gets a white edge on the side it is held.
    v.upper.forEach((m, k) => {
      const y = yOf(m);
      const heldIn = prev && prev.upper.includes(m);
      const grabbed = held && drag.voice === k, noteCol = own && !grabbed ? c.resolved : col;
      s += `<rect data-voice="${k}" class="roll-block" x="${f(x0 + 4)}" y="${f(y - noteH / 2)}" width="${f(bw)}" height="${noteH}" rx="3" fill="${rgba(noteCol, grabbed ? 0.75 : isSel || held ? 0.34 : own ? 0.16 : 0.07)}" stroke="${rgba(noteCol, isSel || held ? 0.95 : own ? 0.6 : 0.3)}" stroke-width="1"/>`;
      // Notes a semitone apart overlap: move the upper label to the middle of the block.
      const crowded = v.upper.includes(m - 1) || v.upper.includes(m - 2) && semi * 2 < noteH;
      s += `<text x="${f(x0 + (heldIn ? 10 : 8) + (crowded ? bw / 2 : 0))}" y="${f(y + 3.5)}" class="roll-note">${esc(midiName(m, n.spell))}</text>`;
    });
    s += `</g>`;
    // Connections to the next chord: anchors (held notes) as white bridges, moves as thin lines.
    if (next && nextAdj) {
      const xe = x1 - 4, xs = x1 + 4;
      for (const [m0, m1] of drag ? alignVoices(v.upper, next.upper).pairs : next.pairs || []) {
        if (m0 === m1) {
          anchors++;
          bridges.push({ x: x1, y: yOf(m0) });
        } else {
          const d = Math.abs(m1 - m0);
          const stepCol = rgba(ink, 0.6), leapCol = rgba(ink, 0.4);
          s += `<line x1="${f(xe)}" y1="${f(yOf(m0))}" x2="${f(xs)}" y2="${f(yOf(m1))}" stroke="${d <= 2 ? stepCol : leapCol}" stroke-width="${d <= 2 ? 1.6 : 1.3}"${d > 2 ? ' stroke-dasharray="3 2"' : ''}/>`;
        }
      }
      if (v.bass === next.bass) bridges.push({ x: x1, y: bassY + 9 });
      if (hasParallelOuter({ bass: v.bass, up: v.upper }, { bass: next.bass, up: next.upper })) {
        s += `<text x="${f(x1)}" y="${bassY - 12}" text-anchor="middle" class="roll-warn"><title>${esc(t('roll.parallel'))}</title>∥</text>`;
      }
    }
  });
  for (const b of bridges) {
    // One short bar per common tone, across the bar line between the two blocks of the note.
    s += `<rect x="${f(b.x - 8)}" y="${f(b.y - 1.4)}" width="16" height="2.8" rx="1.4" fill="${c.anchor}" stroke="${theme().scene.labelStroke}" stroke-width="0.8"><title>${esc(t('roll.anchorTip'))}</title></rect>`;
  }
  if (playBeat != null && playBeat >= 0) s += `<g class="playhead" pointer-events="none">${rollPlayhead(g, playBeat)}</g>`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" class="roll-svg">${s}</svg>`, anchors };
}
