// The scale of a section: a menu of the six modes on the tonic, from bright to dark, and the modes that
// share the section's notes. Pointing at one plays the move it is known by.

import { t } from '../i18n/strings.js';
import { MODES, keyOn, keysOfMode, keysEqual, keyId, keyFromId, relatedModes, effectiveChord } from '../engine/keys.js';
import { chordSymbol } from '../engine/chords.js';
import { parseRoman } from '../engine/idioms.js';
import { noteName, pc } from '../engine/pitch.js';
import { voiceSequence } from '../engine/voicing.js';
import { esc, keyLong } from './panels.js';

const MOVES = { lydian: 'I II I', major: 'I IV V I', mixolydian: 'I bVII IV I', dorian: 'i IV i', minor: 'i iv v i', phrygian: 'i bII i' };
const moveIn = key => MOVES[key.mode].split(' ').map(roman => parseRoman(roman, key));

/** [{ notes, beats }] of the mode's typical move. */
export function typicalMove(key) {
  const chords = moveIn(key), voiced = voiceSequence(chords.map(c => ({ chord: effectiveChord(c, key, 1), tex: 1 })));
  return voiced.map((v, i) => ({ notes: v.notes, beats: i === chords.length - 1 ? 2 : 1 }));
}

export function renderKeyMenu(key, open) {
  const row = k => `<button class="mode-row${keysEqual(k, key) ? ' on' : ''}" data-setkey="${keyId(k)}"><b>${esc(t('mode.' + k.mode))}</b><span>${esc(t('mode.mood.' + k.mode))}</span><i>${esc(moveIn(k).map(c => chordSymbol(c)).join(' – '))}</i></button>`;
  const tonics = keysOfMode(key.mode).map(k => `<option value="${keyId(k)}"${pc(k.tonic) === pc(key.tonic) ? ' selected' : ''}>${esc(noteName(k.tonic))}</option>`).join('');
  return `<select id="keyTonic" title="${esc(t('key.tonic'))}">${tonics}</select>
    <span class="mode-menu"><button id="modeBtn" aria-expanded="${open}" title="${esc(t('key.scale'))}">${esc(t('mode.' + key.mode))} ▾</button>${open ? `<div class="mode-pop">
      <div class="mode-title">${esc(t('mode.title', { tonic: noteName(key.tonic) }))}</div>${MODES.map(m => row(keyOn(pc(key.tonic), m))).join('')}
      <div class="mode-title">${esc(t('mode.same'))}</div><div class="mode-same">${relatedModes(key).map(k => `<button data-setkey="${keyId(k)}">${esc(keyLong(k))}</button>`).join('')}</div>
    </div>` : ''}</span>`;
}

export function bindKeyMenu({ S, sec, renderMain, setKey, hoverAudition, leaveHover, playSteps }) {
  const head = document.querySelector('#stageHead');
  const close = () => { if (S.modeMenu) { S.modeMenu = false; leaveHover(); renderMain(); } };
  head.addEventListener('change', e => { if (e.target.id === 'keyTonic') setKey(keyFromId(e.target.value)); });
  head.addEventListener('click', e => {
    const choice = e.target.closest('[data-setkey]');
    if (choice) {
      const key = keyFromId(choice.dataset.setkey);
      leaveHover();
      if (keysEqual(key, sec().key)) close();
      else { S.modeMenu = false; setKey(key); }
    } else if (e.target.closest('#modeBtn')) { if (S.modeMenu) close(); else { S.modeMenu = true; renderMain(); } }
  });
  head.addEventListener('mouseover', e => {
    const choice = e.target.closest('[data-setkey]');
    if (choice && !choice.contains(e.relatedTarget)) hoverAudition(() => playSteps(typicalMove(keyFromId(choice.dataset.setkey)), 96));
  });
  head.addEventListener('mouseout', e => {
    const choice = e.target.closest('[data-setkey]');
    if (choice && !choice.contains(e.relatedTarget)) leaveHover();
  });
  // Only the menu goes: redrawing the stage here would take away what is being pressed.
  document.addEventListener('pointerdown', e => {
    if (!S.modeMenu || e.target.closest('.mode-menu')) return;
    S.modeMenu = false; leaveHover();
    head.querySelector('.mode-pop')?.remove();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
