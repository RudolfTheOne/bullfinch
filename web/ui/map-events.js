// The song map, and the MIDI clips on it and above the stage.

import { t } from '../i18n/strings.js';
import { makeSection, moveSection } from '../engine/song.js';
import { switchSection } from './commands.js';
import { commit } from './edits.js';
import { $, S, host, prof, sec } from './state.js';
import { render } from './view.js';

export function bindSectionMap() {
  // Section map.
  const map = $('#sectionMap');
  map.addEventListener('click', e => {
    const mv = e.target.closest('[data-secmove]'), dup = e.target.closest('[data-secdup]'), del = e.target.closest('[data-secdel]');
    if (mv) { const [i, d] = mv.dataset.secmove.split(':').map(Number); commit(() => { moveSection(S.song, i, i + d); if (S.si === i) S.si = Math.max(0, Math.min(S.song.sections.length - 1, i + d)); }); return; }
    if (dup) { const i = +dup.dataset.secdup; commit(() => { const c = JSON.parse(JSON.stringify(S.song.sections[i])); c.id = c.id + 'd' + Date.now().toString(36); c.arrival = null; S.song.sections.splice(i + 1, 0, c); S.si = i + 1; }); return; }
    if (del) { const i = +del.dataset.secdel; if (S.song.sections.length <= 1) return; commit(() => { S.song.sections.splice(i, 1); S.si = Math.min(S.si, S.song.sections.length - 1); S.sel = null; }); return; }
    if (e.target.closest('[data-clip]')) { S.message = t('midi.how'); render(); return; }
    const card = e.target.closest('[data-sec]');
    if (card) switchSection(+card.dataset.sec);
  });
  map.addEventListener('change', e => {
    if (e.target.id === 'secAdd' && e.target.value) {
      const kind = e.target.value;
      commit(() => {
        const last = S.song.sections[S.song.sections.length - 1];
        const s = makeSection(kind, last ? last.key : sec().key, [], { texture: prof().texture ?? 1 });
        // Where a section goes by its kind: an outro at the end, an intro at the start, the rest after the
        // current section. It can be dragged elsewhere afterwards.
        const at = kind === 'outro' ? S.song.sections.length : kind === 'intro' ? 0 : S.si + 1;
        S.song.sections.splice(at, 0, s);
        S.si = at; S.sel = null; S.ghostsOpen = true;
      });
    }
  });
  // Drag a card to reorder. setData is required for the drag to start in Firefox and Safari. While dragging,
  // a bright line shows where the section will land (before or after the card under the pointer; the
  // "+ Section" area = at the end).
  let dragFrom = null, dropAt = null;
  const clearDrop = () => map.querySelectorAll('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
  map.addEventListener('dragstart', e => {
    const c = e.target.closest('[data-sec]');
    if (!c) return;
    dragFrom = +c.dataset.sec;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'section:' + dragFrom);
    c.classList.add('dragging');
  });
  map.addEventListener('dragover', e => {
    if (dragFrom == null) return;
    const c = e.target.closest('[data-sec]'), end = e.target.closest('.sec-add');
    if (!c && !end) return;
    e.preventDefault();
    clearDrop();
    if (end) { dropAt = S.song.sections.length; map.querySelector(`[data-sec="${S.song.sections.length - 1}"]`)?.classList.add('drop-after'); return; }
    const r = c.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
    dropAt = +c.dataset.sec + (after ? 1 : 0);
    c.classList.add(after ? 'drop-after' : 'drop-before');
  });
  map.addEventListener('dragend', () => { clearDrop(); map.querySelector('.dragging')?.classList.remove('dragging'); dragFrom = null; dropAt = null; });
  map.addEventListener('drop', e => {
    if (dragFrom == null || dropAt == null) return;
    e.preventDefault();
    const from = dragFrom, to = dropAt > from ? dropAt - 1 : dropAt;
    clearDrop(); dragFrom = null; dropAt = null;
    if (to === from) return;
    commit(() => { const active = S.song.sections[S.si]; moveSection(S.song, from, to); S.si = S.song.sections.indexOf(active); });
  });
}

/** Clips on the section map. The native drag takes over the pointer, so the page sees no pointerup after it. */
export function bindMidiDrag() {
  let from = null;
  document.addEventListener('pointerdown', e => {
    const clip = e.target.closest('[data-clip]');
    from = clip && { x: e.clientX, y: e.clientY, scope: clip.dataset.clip };
  });
  // Without this the card around the clip would start its own drag, the one that reorders sections.
  document.addEventListener('mousedown', e => { if (e.target.closest('[data-clip]')) e.preventDefault(); });
  document.addEventListener('pointermove', e => {
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5) return;
    const { scope } = from;
    from = null;
    host.dragMidi(scope === 'song' ? null : +scope);
  });
  document.addEventListener('pointerup', () => { from = null; });
}
