// Dragging on the stage: the length of a chord, its place, and new chords from the lists.

import { t } from '../i18n/strings.js';
import { gridChord } from './palette.js';
import { chordSymbol, newChordId } from '../engine/chords.js';
import { MAX_SECTION_BEATS, moveChord, partList } from '../engine/song.js';
import { insertWritten, replaceSelected, totalBeats } from './commands.js';
import { commit } from './edits.js';
import { leaveHover } from './listening.js';
import { $, S, sec } from './state.js';
import { render, renderMain } from './view.js';

let dragging = null, moveJustEnded = false;
/** A click that only ends a drag is not a choice. */
export const justDragged = () => !!dragging || moveJustEnded;

export function bindStageDrag() {
  const stage = $('#stage');
  // Resize by dragging the right edge of a tile.
  stage.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-act="resize"]');
    if (!h) return;
    e.preventDefault();
    const part = h.dataset.part === 'body' ? 'body' : +h.dataset.part, idx = +h.dataset.idx;
    const c = partList(sec(), part)[idx];
    dragging = { part, idx, x0: e.clientX, b0: c.beats, snapshot: JSON.stringify(S.song), moved: false };
    S.sel = { part, idx };
    S.pointerBusy = true;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - dragging.x0;
    const raw = dragging.b0 + dx / S.geometry.ppb;
    const nb = Math.max(1, Math.min(16, Math.round(raw / S.snap) * S.snap || S.snap));
    const c = partList(sec(), dragging.part)[dragging.idx];
    if (c.beats !== nb) { c.beats = nb; dragging.moved = true; S.ghostsOpen = false; renderMain(); }
  });
  const endResize = keep => {
    if (!dragging) return;
    const d = dragging;
    S.pointerBusy = false;
    setTimeout(() => { dragging = null; }, 0);   // after the click that follows the release
    if (!d.moved) return;
    const after = S.song;
    S.song = JSON.parse(d.snapshot);
    if (keep) commit(() => { S.song = after; }); else render();
  };
  stage.addEventListener('pointerup', () => endResize(true));
  stage.addEventListener('pointercancel', () => endResize(false));

  // Move a chord: grab its crystal or tile and drop it between two other chords (Alt/Option = copy, as in Live).
  // The crystal follows the pointer and a marker shows where it will land; the chords keep their lengths.
  let move = null;
  const mark = document.createElement('div'); mark.id = 'moveMark'; mark.hidden = true; document.body.appendChild(mark);
  const label = document.createElement('div'); label.id = 'moveLabel'; label.hidden = true; document.body.appendChild(label);
  const gemCenters = () => [...stage.querySelectorAll('.gem[data-act="chord"]')]
    .map(el => { const r = el.getBoundingClientRect(); return { idx: +el.dataset.idx, x: r.left + r.width / 2 }; })
    .sort((a, b) => a.idx - b.idx);
  const carry = (from, dx, dy) => {
    const scale = $('#stage svg').getScreenCTM()?.a || 1;
    for (const el of stage.querySelectorAll(`.gem[data-idx="${from}"], .lbl[data-idx="${from}"]`)) {
      el.classList.toggle('carried', dx != null);
      el.style.transform = dx == null ? '' : `translate(${dx / scale}px, ${dy / scale}px)`;
    }
  };
  const slotAt = (x, cs) => cs.filter(c => c.x < x).length;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || dragging) return;
    const c = e.target.closest('[data-act="chord"]');
    if (!c || c.closest('.ghost')) return;
    e.preventDefault();   // no text selection or native drag; the click still selects the chord
    S.pointerBusy = true;
    move = { from: +c.dataset.idx, x0: e.clientX, y0: e.clientY, started: false, id: e.pointerId };
  });
  // Move and release are followed on the whole document, so leaving the stage mid-drag loses nothing.
  document.addEventListener('pointermove', e => {
    if (!move) return;
    if (!move.started) {
      if (Math.hypot(e.clientX - move.x0, e.clientY - move.y0) < 6) return;
      move.started = true; move.cs = gemCenters();
      document.body.classList.add('chord-moving');
      leaveHover();
    }
    const cs = move.cs, k = slotAt(e.clientX, cs), copy = e.altKey;
    move.to = k; move.copy = copy;
    const noop = !copy && (k === move.from || k === move.from + 1);
    const sr = $('#stage svg').getBoundingClientRect();
    const xm = k === 0 ? cs[0].x - 28 : k >= cs.length ? cs[cs.length - 1].x + 28 : (cs[k - 1].x + cs[k].x) / 2;
    Object.assign(mark.style, { left: Math.round(xm - 1) + 'px', top: Math.round(sr.top + 30) + 'px', height: Math.round(sr.height - 60) + 'px' });
    mark.hidden = noop;
    carry(move.from, e.clientX - move.x0, e.clientY - move.y0);
    const name = S.viewModel.body[move.from]?.name || '';
    label.textContent = noop ? name : t(copy ? 'move.copy' : 'move.to', { chord: name, n: !copy && k > move.from ? k : k + 1 });
    Object.assign(label.style, { left: e.clientX + 14 + 'px', top: e.clientY + 14 + 'px' });
    label.hidden = false;
  });
  const endMove = commitIt => {
    if (!move) return;
    const m = move; move = null;
    S.pointerBusy = false;
    mark.hidden = true; label.hidden = true; document.body.classList.remove('chord-moving');
    if (!m.started) return;
    carry(m.from, null);
    moveJustEnded = true; setTimeout(() => { moveJustEnded = false; }, 0);
    if (!commitIt || m.to == null) return;
    const s = sec(), from = m.from, k = m.to;
    if (m.copy) {
      const c = s.chords[from];
      if (totalBeats(s) + c.beats > MAX_SECTION_BEATS) { S.message = t('sec.full'); render(); return; }
      commit(() => { s.chords.splice(k, 0, { ...JSON.parse(JSON.stringify(c)), id: newChordId() }); S.sel = { part: 'body', idx: k }; }, t('move.copied', { chord: S.viewModel.body[from].name }));
      return;
    }
    if (k === from || k === from + 1) return;
    const to = k > from ? k - 1 : k;
    commit(() => { moveChord(s, from, to); S.sel = { part: 'body', idx: to }; }, t('move.moved', { chord: S.viewModel.body[from].name, n: to + 1 }));
  };
  document.addEventListener('pointerup', () => endMove(true));
  document.addEventListener('pointercancel', () => endMove(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && move?.started) endMove(false); });

  // Drag a chord (palette, suggestions, replacements, more options) onto the stage: dropped on a chord it
  // replaces that chord (length kept); dropped on the floor or on "+ chord" it is added at the end.
  let dragChord = null;
  const chordOfSource = el => {
    if (el.dataset.pal) return gridChord(sec().key, el.dataset.pal);
    if (el.dataset.more != null) return S.moreList[+el.dataset.more]?.chord;
    if (el.dataset.alt != null || el.dataset.sug != null) return S.ghostList[+(el.dataset.alt ?? el.dataset.sug)]?.chord;
    return null;
  };
  document.addEventListener('dragstart', e => {
    const src = e.target.closest?.('[data-pal], [data-more], [data-alt], [data-sug]');
    if (!src) return;
    dragChord = chordOfSource(src);
    if (!dragChord) return;
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', chordSymbol(dragChord));
    leaveHover();
    document.body.classList.add('chord-dragging');
  });
  document.addEventListener('dragend', () => { dragChord = null; document.body.classList.remove('chord-dragging'); markDrop(null); });
  const markDrop = el => {
    document.querySelectorAll('#stage .drop-target').forEach(x => x.classList.remove('drop-target'));
    if (el && el.dataset.part != null) document.querySelectorAll(`#stage [data-act="chord"][data-part="${el.dataset.part}"][data-idx="${el.dataset.idx}"]`).forEach(x => x.classList.add('drop-target'));
  };
  stage.addEventListener('dragover', e => {
    if (!dragChord) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    markDrop(e.target.closest('[data-act="chord"]'));
  });
  stage.addEventListener('drop', e => {
    if (!dragChord) return;
    e.preventDefault();
    const chord = dragChord, target = e.target.closest('[data-act="chord"]');
    dragChord = null; markDrop(null); document.body.classList.remove('chord-dragging');
    if (target) {
      S.sel = { part: target.dataset.part === 'body' ? 'body' : +target.dataset.part, idx: +target.dataset.idx };
      S.edMode = 'replace'; S.ghostsOpen = true;
      replaceSelected(chord);
    } else { S.sel = null; S.edMode = 'insert'; insertWritten(chord); }
  });
}
