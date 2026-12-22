// The view of playing patterns.

import { t } from '../i18n/strings.js';
import { patternName } from './names.js';
import { renderPatternColumns } from './patterns.js';
import { getPattern } from '../engine/patterns.js';
import { commit } from './edits.js';
import { auditionPattern, hoverAudition, leaveHover } from './listening.js';
import { $, LIKED_KEY, S, host, sec } from './state.js';
import { patternState, patternTarget, render, renderMain } from './view.js';

/** The chord chosen in one view stays chosen in the other. */
function show(view) {
  if (view === 'patterns') { S.patternChord = S.sel?.idx ?? null; S.sel = null; S.ghostsOpen = false; }
  else {
    S.sel = sec().chords[S.patternChord] ? { part: 'body', idx: S.patternChord } : null;
    S.edMode = S.sel ? 'replace' : 'insert'; S.ghostsOpen = !!S.sel || !sec().chords.length;
  }
  S.mainView = view; S.patternMenu = false;
  leaveHover();
  render();
}

/** Patterns for the chord selected on the stage. */
function bindPatternMenu() {
  const pop = $('#patternPop');
  const close = () => { S.patternMenu = false; pop.hidden = true; leaveHover(); };
  const use = id => commit(() => { sec().chords[S.sel.idx].pattern = id; });
  $('#editor').addEventListener('click', e => { if (e.target.closest('[data-patternmenu]')) { S.patternMenu = !S.patternMenu; leaveHover(); renderMain(); } });
  pop.addEventListener('click', e => {
    const like = e.target.closest('[data-like]')?.dataset.like, card = e.target.closest('[data-pattern]');
    if (like) { toggleFavourite(like); renderMain(); }
    else if (e.target.closest('[data-allpatterns]')) show('patterns');
    else if (e.target.closest('[data-samepattern]')) use(null);
    else if (card) use(card.dataset.pattern);
  });
  pop.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.pattern')) e.target.click(); });
  listenOnHover(pop, () => S.sel?.idx);
  document.addEventListener('pointerdown', e => { if (S.patternMenu && !e.target.closest('#patternPop, [data-patternmenu]')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.patternMenu) { e.stopImmediatePropagation(); close(); renderMain(); } });
}

function toggleFavourite(id) {
  if (!S.favourites.delete(id)) S.favourites.add(id);
  host.setPref(LIKED_KEY, JSON.stringify([...S.favourites]));
}
/** chord() = index of the chord that the pattern would be for, null for the section. */
function listenOnHover(box, chord) {
  box.addEventListener('mouseover', e => {
    const card = e.target.closest('[data-pattern]');
    if (card && !card.contains(e.relatedTarget)) hoverAudition(() => auditionPattern(card.dataset.pattern, chord()));
  });
  box.addEventListener('mouseout', e => {
    const card = e.target.closest('[data-pattern]');
    if (card && !card.contains(e.relatedTarget)) leaveHover();
  });
}

export function bindPatterns() {
  document.addEventListener('click', e => {
    const view = e.target.closest('[data-mainview]');
    if (view && view.dataset.mainview !== S.mainView) show(view.dataset.mainview);
  });
  bindPatternMenu();
  const pats = $('#patterns');
  pats.addEventListener('click', e => {
    const hit = name => e.target.closest(`[data-${name}]`)?.dataset[name];
    const like = hit('like'), kind = hit('kind'), chip = hit('chip'), swing = hit('swing'), pattern = hit('pattern');
    if (like) {
      toggleFavourite(like);
      render();
    } else if (kind) {
      S.patternKind = kind; S.patternFilter = { ...S.patternFilter, group: null, search: '' };
      render();
      $('#patterns .busy-cols').scrollTop = 0;
    } else if (chip) {
      S.patternFilter = { ...S.patternFilter, [chip]: hit('value') || null };
      render();
    } else if (swing) {
      commit(() => { sec().swing = swing === 'auto' ? null : +swing; });
      auditionPattern(patternTarget().pattern ?? sec().pattern);
    } else if (hit('patternfolder')) host.openPatternsFolder();
    else if (hit('patternfor')) { S.patternChord = hit('patternfor') === 'section' ? null : +hit('patternfor'); render(); }
    else if (hit('patternreset')) commit(() => { patternTarget().pattern = null; });
    else if (pattern) commit(() => { patternTarget().pattern = pattern; });
    else if (hit('patternall')) {
      const { pattern: id, swing: amount } = sec();
      commit(() => { for (const s of S.song.sections) { s.pattern = id; s.swing = amount; } }, t('pat.usedAll', { name: patternName(getPattern(id)) }));
    }
  });
  pats.addEventListener('keydown', e => {
    if ((e.key === 'Enter') && e.target.matches('.pattern')) e.target.click();
  });
  pats.addEventListener('input', e => {
    if (e.target.id !== 'patternSearch') return;
    S.patternFilter = { ...S.patternFilter, search: e.target.value.trim() };
    $('#patterns .busy-cols').innerHTML = renderPatternColumns(patternState());
  });
  listenOnHover(pats, () => S.patternChord);
}
