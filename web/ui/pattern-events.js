// The view of playing patterns.

import { t } from '../i18n/strings.js';
import { renderPatternColumns } from './patterns.js';
import { getPattern } from '../engine/patterns.js';
import { commit } from './edits.js';
import { auditionPattern, hoverAudition, leaveHover } from './listening.js';
import { $, LIKED_KEY, S, host, sec } from './state.js';
import { patternState, patternTarget, render } from './view.js';

export function bindPatterns() {
  // Playing patterns.
  document.addEventListener('click', e => {
    const view = e.target.closest('[data-mainview]');
    if (!view) return;
    S.mainView = view.dataset.mainview; S.sel = null; S.ghostsOpen = S.mainView === 'chords' && !sec().chords.length;
    leaveHover();
    render();
  });
  const pats = $('#patterns');
  pats.addEventListener('click', e => {
    const hit = name => e.target.closest(`[data-${name}]`)?.dataset[name];
    const like = hit('like'), kind = hit('kind'), chip = hit('chip'), swing = hit('swing'), pattern = hit('pattern');
    if (like) {
      if (!S.favourites.delete(like)) S.favourites.add(like);
      host.setPref(LIKED_KEY, JSON.stringify([...S.favourites]));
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
      commit(() => { for (const s of S.song.sections) { s.pattern = id; s.swing = amount; } }, t('pat.usedAll', { name: getPattern(id).name }));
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
  pats.addEventListener('mouseover', e => {
    const card = e.target.closest('[data-pattern]');
    if (card && !card.contains(e.relatedTarget)) hoverAudition(() => auditionPattern(card.dataset.pattern));
  });
  pats.addEventListener('mouseout', e => {
    const card = e.target.closest('[data-pattern]');
    if (card && !card.contains(e.relatedTarget)) leaveHover();
  });
}
