// The chords on the stage, the editor under it, the replacement pop-up and the piano roll.

import { t } from '../i18n/strings.js';
import { bindKeyMenu } from './key-menu.js';
import { MAX_REPEATS, partList, voiceSong } from '../engine/song.js';
import { acceptPlayed, applyGhost, chordKey, closeGhosts, dropPlayed, deleteSelected, markHover, openAppend, selectChord, setEdMode, setLength, setSectionKeyCmd, smoothSection, switchSection, transposeSong } from './commands.js';
import { commit } from './edits.js';
import { cancelHover, hearOnce, hoverAudition, hoverChord, leaveHover, playSteps } from './listening.js';
import { K } from './keys.js';
import { noteJustMoved, releaseNotes } from './note-drag.js';
import { justDragged } from './stage-drag.js';
import { $, MAP_KEY, S, SIDE_KEY, host, sec } from './state.js';
import { findNode } from './suggestions.js';
import { drawStage, placeChordPop, redrawZoom, render, renderMain, renderSide } from './view.js';

export function bindStage() {
  // Stage head.
  $('#stageHead').addEventListener('click', e => {
    const rep = e.target.closest('[data-rep]');
    if (e.target.closest('[data-keyscope]')) { S.keyScope = S.keyScope === 'song' ? 'section' : 'song'; renderMain(); return; }
    if (rep) commit(() => { const s = sec(); s.repeats = Math.max(1, Math.min(MAX_REPEATS, s.repeats + +rep.dataset.rep)); });
  });
  bindKeyMenu({ S, sec, renderMain, hoverAudition, leaveHover, playSteps, setKey: k => S.keyScope === 'song' ? transposeSong(k) : setSectionKeyCmd(k) });
  $('#zoom').addEventListener('input', e => { S.zoom = +e.target.value; redrawZoom(); });
  $('#fitBtn').addEventListener('click', () => { S.zoom = null; renderMain(); });
  for (const id of ['#sideShow', '#sideHide']) $(id).addEventListener('click', () => { S.sideOpen = !S.sideOpen; host.setPref(SIDE_KEY, S.sideOpen ? '1' : '0'); render(); });
  $('#mapBtn').addEventListener('click', () => { S.mapOpen = !S.mapOpen; host.setPref(MAP_KEY, S.mapOpen ? '1' : '0'); render(); });
  $('#viewBar').addEventListener('click', e => {
    if (e.target.closest('[data-clip]')) { S.message = t('midi.how'); render(); }
  });
  $('#textureBox').addEventListener('click', e => { const tex = e.target.closest('[data-sectex]'); if (tex) commit(() => { sec().texture = +tex.dataset.sectex; }); });
  $('#snapSel').addEventListener('change', e => { S.snap = +e.target.value; });

  // A chord played on the keyboard waits in place of the selected one: a click anywhere but on it, or on the
  // candidates and the keys, leaves the selected chord as it was. The click itself goes on as usual.
  document.addEventListener('click', e => {
    if (!K.pending || e.target.closest?.('[data-act="keep"], #chordPop, #sidePanel, #keysBar, #keysPill')) return;
    if (dropPlayed({ redraw: false })) setTimeout(() => { drawStage(); placeChordPop(findNode(S.viewModel, S.sel)); markHover(); }, 0);
  }, true);

  $('#rollHead').addEventListener('click', e => { if (e.target.closest('[data-smoothvoices]')) smoothSection(); });

  // Stage.
  const stage = $('#stage');
  stage.addEventListener('click', e => {
    if (justDragged()) return;
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'keep') acceptPlayed();
    else if (act === 'chord') selectChord(a.dataset.part, a.dataset.idx);
    else if (act === 'ghost') applyGhost(+a.dataset.i);
    else if (act === 'append') openAppend();
    else if (act === 'bg') { if (S.ghostsOpen || S.sel) closeGhosts(); }
    else if (act === 'portplay') { const n = portNotes(a); if (n) host.audition(n); }
    else if (act === 'port') { const d = a.dataset.side === 'prev' ? -1 : 1; const i = S.si + d; if (i >= 0 && i < S.song.sections.length) switchSection(i); }
  });
  stage.addEventListener('mouseover', e => {
    const g = e.target.closest('[data-act="ghost"]');
    if (g) {
      // Only on entering a ghost: moving inside it must not restart the sound.
      const i = +g.dataset.i;
      if (S.hoverGhost === i) return;
      S.hoverGhost = i; drawStage(); renderSide();
      hoverChord(S.ghostList[i].voicing.notes);
      return;
    }
    const pg = e.target.closest('[data-act="portplay"]');
    if (pg && !pg.contains(e.relatedTarget)) { const n = portNotes(pg); if (n) hoverChord(n); return; }
    // A chord of the song sounds also while suggestions are open: choosing the next one, you want to hear this one again.
    const c = e.target.closest('[data-act="chord"]');
    if (c && !c.contains(e.relatedTarget)) hoverAudition(() => {
      const idx = +c.dataset.idx, vo = voiceSong(S.song)[S.si].body[idx];
      if (vo) hearOnce(chordKey(idx, vo), () => host.audition(vo.notes, { quiet: true, dur: 1 }));
    });
  });
  stage.addEventListener('mouseout', e => {
    const g = e.target.closest('[data-act="ghost"]');
    if (g && !e.relatedTarget?.closest?.(`[data-act="ghost"][data-i="${g.dataset.i}"]`)) { leaveHover(); S.hoverGhost = null; drawStage(); renderSide(); }
    else {
      // A crystal is several shapes: moving between them inside one chord must not cancel its sound.
      const c = e.target.closest('[data-act="chord"]');
      if (c && !c.contains(e.relatedTarget)) cancelHover();
    }
  });

  // Editor.
  $('#editor').addEventListener('click', e => {
    const len = e.target.closest('[data-len]'), tex = e.target.closest('[data-tex]');
    if (len) setLength(+len.dataset.len);
    else if (tex) commit(() => { const c = partList(sec(), S.sel.part)[S.sel.idx]; c.tex = tex.dataset.tex === 'inherit' ? null : +tex.dataset.tex; });
    else if (e.target.closest('[data-edmode]')) setEdMode(e.target.closest('[data-edmode]').dataset.edmode);
    else if (e.target.closest('[data-act-delete]')) deleteSelected();
  });
  $('#stageScroll').addEventListener('scroll', () => { if (S.sel) placeChordPop(findNode(S.viewModel, S.sel)); }, { passive: true });
  window.addEventListener('resize', () => { if (S.sel) placeChordPop(findNode(S.viewModel, S.sel)); });
  const ed = $('#chordPop');
  ed.addEventListener('click', e => { const a = e.target.closest('[data-alt]'); if (a) applyGhost(+a.dataset.alt); });
  ed.addEventListener('mouseover', e => {
    const a = e.target.closest('[data-alt]');
    if (!a) return;
    const i = +a.dataset.alt;
    if (S.hoverGhost === i) return;
    S.hoverGhost = i; drawStage(); markHover();
    hoverChord(S.ghostList[i].voicing.notes);
  });
  ed.addEventListener('mouseout', e => {
    const a = e.target.closest('[data-alt]');
    if (a && !a.contains(e.relatedTarget)) { leaveHover(); S.hoverGhost = null; drawStage(); markHover(); }
  });
  $('#editor').addEventListener('change', e => {
    if (e.target.id !== 'chordTex' || !S.sel) return;
    const v = e.target.value;
    commit(() => { const c = partList(sec(), S.sel.part)[S.sel.idx]; c.tex = v === 'inherit' ? null : +v; });
  });

  // Piano roll.
  $('#roll').addEventListener('click', e => {
    if (noteJustMoved()) return;
    const back = e.target.closest('[data-release]');
    if (back) { releaseNotes(+back.dataset.release); return; }
    const a = e.target.closest('[data-act="chord"]'); if (a) selectChord(a.dataset.part, a.dataset.idx);
  });
  const ss = $('#stageScroll'), rs = $('#rollScroll');
  ss.addEventListener('scroll', () => { rs.scrollLeft = ss.scrollLeft; });
  rs.addEventListener('scroll', () => { ss.scrollLeft = rs.scrollLeft; });
}

function portNotes(el) {
  const v = voiceSong(S.song);
  if (el.dataset.side === 'next') return v[S.si + 1]?.body[0]?.notes || null;
  return v[S.si - 1]?.last?.notes || null;
}
