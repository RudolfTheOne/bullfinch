// The side panel: suggestions, the palette and modulation.

import { circleChord, gridChord } from './palette.js';
import { parseChord } from '../engine/chords.js';
import { effectiveChord, keyFromId } from '../engine/keys.js';
import { applyGhost, applyPath, insertSuggestion, insertWritten, markHover, pickModKey, playGhostInContext, playSeam, dropModulation, replaceSelected } from './commands.js';
import { auditionInContext, hoverChord, leaveHover } from './listening.js';
import { $, S, prof, sec } from './state.js';
import { contextAfter } from './suggestions.js';
import { drawStage, previewChord, previewOf, render, renderSide } from './view.js';

export function bindSidePanel() {
  // Side panel.
  const side = $('#sidePanel');
  // Any chord typed by name: replaces the selected chord or goes in where a suggestion would.
  side.addEventListener('submit', e => {
    if (!e.target.matches('[data-chordtype]')) return;
    e.preventDefault();
    const v = e.target.querySelector('input').value.trim();
    const chord = v ? parseChord(v) : null;
    if (!chord) { S.typed = v; S.typedError = !!v; renderSide(); $('#chordType')?.focus(); return; }
    S.typed = ''; S.typedError = false;
    const c = { ...chord, beats: prof().beatsPerChord || 4, tex: 0 };   // as written, whatever the section's texture
    if (S.sel && S.edMode === 'replace') replaceSelected(c); else insertSuggestion({ chord: c });
  });
  side.addEventListener('input', e => { if (e.target.id === 'chordType') { S.typed = e.target.value; if (S.typedError) { S.typedError = false; e.target.classList.remove('err'); } } });
  side.addEventListener('click', e => {
    if (e.target.closest('[data-moretoggle]')) { S.moreOpen = !S.moreOpen; renderSide(); return; }
    const mp = e.target.closest('[data-moreplay]');
    if (mp) { const r = S.moreList[+mp.dataset.moreplay]; if (r) auditionInContext(S.ghostCtx?.prevVoicing, r.voicing, S.ghostCtx?.nextVoicing); return; }
    const more = e.target.closest('[data-more]');
    if (more) { const r = S.moreList[+more.dataset.more]; if (r) { S.hoverMore = null; if (S.sel && S.edMode === 'replace') replaceSelected(r.chord); else insertSuggestion(r); } return; }
    const play = e.target.closest('[data-sugplay]');
    if (S.tab === 'suggest' && play) { playGhostInContext(+play.dataset.sugplay); return; }
    const ins = e.target.closest('[data-sugins]') || e.target.closest('[data-sug]');
    if (S.tab === 'suggest' && ins) { applyGhost(+(ins.dataset.sugins ?? ins.dataset.sug)); return; }
    const pv = e.target.closest('[data-palview]'), pal = e.target.closest('[data-pal]'), cc = e.target.closest('[data-circle]');
    if (pv) { S.palView = pv.dataset.palview; renderSide(); return; }
    if (pal || cc) {
      const chord = pal ? gridChord(sec().key, pal.dataset.pal) : circleChord(cc.dataset.circle.split(':')[0], +cc.dataset.circle.split(':')[1], sec().key);
      if (S.sel && S.edMode === 'replace') replaceSelected(chord); else insertWritten(chord);
      return;
    }
    const mk = e.target.closest('[data-modkey]');
    if (mk) { pickModKey(keyFromId(mk.dataset.modkey)); return; }
    const pp = e.target.closest('[data-pathplay]');
    if (pp) { playSeam(+pp.dataset.pathplay); return; }
    const pa = e.target.closest('[data-pathapply]');
    if (pa) { applyPath(+pa.dataset.pathapply); return; }
    if (e.target.closest('[data-modremove]')) { dropModulation(); return; }
    if (e.target.closest('[data-modpick]')) { S.modPick = true; renderSide(); return; }
    if (e.target.closest('[data-modback]')) { S.tab = 'suggest'; render(); }
  });
  side.addEventListener('mouseover', e => {
    const mc = e.target.closest('[data-more]');
    if (mc) {
      const i = +mc.dataset.more;
      if (S.hoverMore === i) return;
      S.hoverMore = i;
      const r = S.moreList[i];
      if (S.sel && S.edMode === 'replace') { S.palPreview = previewOf(r); drawStage(); }
      hoverChord(r.voicing.notes);
      return;
    }
    const sg = e.target.closest('[data-sug]');
    if (S.tab === 'suggest' && sg) {
      const i = +sg.dataset.sug;
      if (S.hoverGhost === i) return;
      S.hoverGhost = i; drawStage(); markHover();
      if (!e.target.closest('[data-sugplay]')) hoverChord(S.ghostList[i].voicing.notes);
      return;
    }
    const cell = e.target.closest('[data-pal]') || e.target.closest('[data-circle]');
    if (cell) {
      const id = cell.dataset.pal || cell.dataset.circle;
      if (S.hoverCell === id) return;
      S.hoverCell = id;
      const chord = cell.dataset.pal ? gridChord(sec().key, cell.dataset.pal) : circleChord(cell.dataset.circle.split(':')[0], +cell.dataset.circle.split(':')[1], sec().key);
      if (S.sel && S.edMode === 'replace') { S.palPreview = previewChord(chord); drawStage(); }
      const e2 = effectiveChord(chord, sec().key, sec().texture);
      const ctx = S.sel && S.edMode === 'replace' && S.repCtx ? S.repCtx : contextAfter(S.sel);
      hoverChord(ctx.slot(e2, e2.texLevel).notes);
    }
    // Modulation paths: no sound on hover; each card has its own "Listen" button.
  });
  side.addEventListener('mouseout', e => {
    const mc = e.target.closest('[data-more]');
    if (mc && !mc.contains(e.relatedTarget)) { leaveHover(); S.hoverMore = null; if (S.palPreview) { S.palPreview = null; drawStage(); } }
    const sg = e.target.closest('[data-sug]');
    if (sg && !sg.contains(e.relatedTarget)) { leaveHover(); if (S.hoverGhost != null) { S.hoverGhost = null; drawStage(); markHover(); } }
    const cell = e.target.closest('[data-pal]') || e.target.closest('[data-circle]');
    if (cell && !cell.contains(e.relatedTarget)) { leaveHover(); S.hoverCell = null; if (S.palPreview) { S.palPreview = null; drawStage(); } }
  });
}
