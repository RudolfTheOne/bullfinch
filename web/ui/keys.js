// The MIDI keyboard in the window: a pill in the status row that is always there (with "Stay in key"), and the
// keys above it once opened, or as soon as a key is played. The keys show what each one plays and light up while
// they are held; they can be clicked, too.

import { t } from '../i18n/strings.js';
import { atmosphere } from './colors.js';
import { esc } from './panels.js';
import { $, DEMO, S, following, host, prof, sec } from './state.js';
import { showBranches } from './view.js';
import { brightness, brightnessToZ } from '../engine/brightness.js';
import { chordSymbol } from '../engine/chords.js';
import { MODIFIERS, SPLIT, compileKeyboard, flipName, isWhite, modifierOf, outOfKey, sectionKeys, variantsOf } from '../engine/keyboard.js';
import { pc } from '../engine/pitch.js';

export const KEYS_KEY = 'keyboard';   // preference: the settings in the browser, where there is no project

/** Settings saved with the project, and what the window knows about the keys. */
export const K = {
  mode: 'assist', inKeyOnly: true, split: SPLIT,
  open: false, closedByHand: false, learning: false,
  live: { held: [], root: -1, modifier: -1, source: 'none', strikes: 0 },
  lastRoot: -1, seenLo: 128, seenHi: -1, pressed: null,
  played: null,   // the last chord played on the keyboard, offered as a suggestion: { chord (effective), name, si }
  pending: false, // the played chord stands in place of the selected one until Enter or a click keeps it, Esc drops it
  pendingRoot: -1, // the left key that chose it: the right hand alone changes that chord while it waits, not the selected one
};

/** The selected chord stays as it was: nothing waits in its place. */
export function settlePlayed() { K.pending = false; K.pendingRoot = -1; }

/** The left key of a chord that waits in place of the selected one, or -1. */
const waitingRoot = () => K.pending && S.sel && S.edMode === 'replace' ? K.pendingRoot : -1;

/** Where the played chord is in the open list of candidates, or -1. */
export function playedIndex() { return K.played ? S.ghostList.findIndex(r => r.midi) : -1; }

/** The played chord shown in place of the selected one, waiting to be kept or dropped: its index, or -1. */
export function pendingIndex() { return K.pending && S.sel && S.edMode === 'replace' && !S.play ? playedIndex() : -1; }

export const keyboardSettings = () => ({ mode: K.mode, inKeyOnly: K.inKeyOnly, split: K.split });

export function useKeyboardSettings(saved) {
  if (!saved) return;
  if (saved.mode === 'assist' || saved.mode === 'plain') K.mode = saved.mode;
  if (typeof saved.inKeyOnly === 'boolean') K.inKeyOnly = saved.inKeyOnly;
  if (Number.isInteger(saved.split) && saved.split > 0 && saved.split < 128) K.split = saved.split;
}

/**
 * Sends the plugin what every key plays. Called on every render; the work is done once the window has been drawn,
 * so that a click is answered at once, and the host skips what it already has.
 */
let syncPending = false;
export function syncKeyboard() {
  if (syncPending) return;
  syncPending = true;
  setTimeout(() => { syncPending = false; sendKeyboard(); }, 0);
}

/** Where a chord played now would go: where its suggestion would be put. */
function keyboardPlace() {
  const idx = S.sel && sec().chords[S.sel.idx] ? S.sel.idx : null;
  if (idx == null) return { around: { si: S.si, at: sec().chords.length, replace: false }, selected: null };
  const root = waitingRoot();
  return { around: { si: S.si, at: S.edMode === 'replace' ? idx : idx + 1, replace: S.edMode === 'replace' }, selected: { si: S.si, idx, ...(root >= 0 && { root }) } };
}

function sendKeyboard() {
  host.setKeyboard?.(compileKeyboard(S.song, prof().register, keyboardSettings(), { events: S.timeline, notes: S.sequence?.notes ?? [], ...keyboardPlace() }));
  if (!host.isPlugin) host.setPref(KEYS_KEY, JSON.stringify(keyboardSettings()));
}

// ---------------------------------------------------------------- what the keys play
function describe(chord, key) {
  if (!chord) return null;
  return { name: chordSymbol(chord), colour: atmosphere(brightnessToZ(brightness(chord, key), key)), out: outOfKey(chord, key) };
}

/** The chord the right hand changes now, as the plugin decides it: [{ modifier, chord }] and a caption. */
function rightTarget(keys) {
  const section = sec(), live = K.live;
  const fromRoot = (root, caption) => ({ variants: keys[root].variants, root, caption });
  if (live.source === 'left' && live.root >= 0) return fromRoot(live.root, 'keys.changes');
  if (following() && S.timeline[S.playStep]) {
    const e = S.timeline[S.playStep], s = S.song.sections[e.si];
    return { variants: variantsOf(e.chord, s.key, e.chord.tex ?? s.texture, prof().register), root: -1, caption: 'keys.changesLoop' };
  }
  if (waitingRoot() >= 0) return fromRoot(K.pendingRoot, 'keys.changes');
  const chord = S.sel && section.chords[S.sel.idx];
  if (chord) return { variants: variantsOf(chord, section.key, chord.tex ?? section.texture, prof().register), root: -1, caption: 'keys.changesSel' };
  return fromRoot(K.lastRoot >= 0 ? K.lastRoot : pc(section.key.tonic), 'keys.changes');
}

// ---------------------------------------------------------------- drawing
const H = 96, BLACK_H = 54, HEAD = 17, GAP = 12;   // HEAD: the names of the zones; GAP: between the hands
const BLACK_PCS = [1, 3, 6, 8, 10];

function badge(x, y) {   // the chord the right hand changes: a small keyboard in the colour of paper
  return `<g class="badge" transform="translate(${x - 7},${y})"><rect width="14" height="9" rx="1.5" fill="var(--c-anchor)"/>`
    + [4, 7, 10].map(v => `<line x1="${v}" y1="0" x2="${v}" y2="5.5" stroke="#12100f" stroke-width="1.3"/>`).join('') + '</g>';
}

/** Relative luminance of a #rrggbb colour, for ink that stays readable on it. */
const luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

/** A chord's name on its colour; a dashed outline when it leaves the key. */
function keyLabel(x, y, w, info, { size = 10 } = {}) {
  if (!info) return '';
  const fit = Math.max(7, Math.min(size, (w - 3) / Math.max(3, info.name.length) * 1.75));
  const ink = luminance(info.colour) > 0.25 ? '#12100f' : '#f4f1ea';
  return `<rect x="${x + 2}" y="${y}" width="${w - 4}" height="${size + 7}" rx="3" fill="${info.colour}"${info.out ? ` stroke="${ink}" stroke-width="1.2" stroke-dasharray="3 2"` : ''}/>`
    + `<text x="${x + w / 2}" y="${y + size + 2}" text-anchor="middle" font-size="${fit}" font-weight="600" fill="${ink}">${esc(info.name)}</text>`;
}

/** The chord the assistant plays now, as the plugin chose it, or null. */
function playedChord() {
  const live = K.live;
  if (K.mode !== 'assist' || live.source === 'none' || live.modifier < 0) return null;
  return rightTarget(sectionKeys(sec(), prof().register, { inKeyOnly: K.inKeyOnly })).variants[live.modifier]?.chord ?? null;
}

/** The crystal on the stage that the right hand is changing right now: the selected one, or the loop's. */
export function keyboardTarget() {
  if (K.mode !== 'assist') return null;
  if (K.live.source === 'loop') return S.playing;
  return K.live.source === 'target' && K.live.root < 0 ? S.sel : null;
}

function drawBoard(width) {
  const section = sec(), key = section.key, keys = sectionKeys(section, prof().register, { inKeyOnly: K.inKeyOnly });
  const assist = K.mode === 'assist', held = new Set(K.live.held);
  const lo = Math.min(K.split - 12, K.seenLo), hi = Math.max(K.split + 12, K.seenHi);
  const notes = []; for (let n = lo - lo % 12; n <= hi + (12 - hi % 12) % 12 && n < 128; n++) notes.push(n);
  const gap = assist && K.split > notes[0] && K.split <= notes[notes.length - 1] ? GAP : 0;
  const whites = notes.filter(isWhite), kw = (width - gap) / whites.length, bw = kw * 0.62;
  const xOf = n => whites.indexOf(n) * kw + (n >= K.split ? gap : 0);
  // The right hand has seven keys; the ones above them repeat the seven and are drawn fainter.
  const rightWhites = whites.filter(n => n >= K.split), repeat = n => assist && n >= K.split && rightWhites.indexOf(n) >= 7;
  const target = assist ? rightTarget(keys) : null;
  const live = K.live, active = live.source !== 'none' ? live.modifier : -1;
  const snap = n => K.inKeyOnly && keys[n % 12].snapped;

  const tip = n => {
    if (!assist) return snap(n) ? t('keys.snappedNote') : '';
    if (n < K.split) {
      const k = keys[n % 12], base = describe(k.variants[0].chord, key);
      return k.snapped ? t('keys.snapped', { chord: base.name }) : base.name;
    }
    const m = modifierOf(n, K.split);
    if (m < 0) return t('keys.muted');
    const v = target.variants[m], name = modName(m, v.chord);
    return v.chord ? `${name}: ${chordSymbol(v.chord)}. ${t('keys.modTip.' + (MODIFIERS[m] === 'flip' ? 'flip' : MODIFIERS[m]))}` : `${name}: ${t('keys.modOff', { chord: chordSymbol(target.variants[0].chord) })}`;
  };

  const white = n => {
    const x = xOf(n), down = held.has(n), dim = assist ? false : snap(n);
    let h = `<g class="key" data-note="${n}"${repeat(n) && !down ? ' opacity="0.45"' : ''}><title>${esc(tip(n))}</title><rect x="${x + 0.5}" y="0.5" width="${kw - 1}" height="${H - 1}" rx="3" fill="${down ? '#cfd6ff' : '#e9e5dc'}" opacity="${dim ? 0.4 : 1}"/>`;
    if (assist && n < K.split) {
      h += keyLabel(x, H - 22, kw, describe(keys[n % 12].variants[0].chord, key));
      if (target.root === n % 12) h += badge(x + kw / 2, BLACK_H + 6);
    } else if (assist) {
      const m = modifierOf(n, K.split), v = target.variants[m];
      h += `<text x="${x + kw / 2}" y="${BLACK_H + 13}" text-anchor="middle" font-size="${Math.min(10, kw / 5.2)}" font-weight="${m === active ? 700 : 500}" fill="${v.chord ? '#3a3631' : '#a8a299'}">${esc(modName(m, v.chord))}</text>`;
      h += v.chord ? keyLabel(x, H - 22, kw, describe(v.chord, key)) : '';
      if (m === active) h += `<rect x="${x + 2}" y="${H - 4}" width="${kw - 4}" height="2.5" rx="1" fill="var(--c-resolved)"/>`;
    }
    if (n === 60) h += `<circle cx="${x + kw / 2}" cy="${assist ? 8 : H - 8}" r="2" fill="#8e877c"/>`;
    return h + '</g>';
  };

  const black = n => {
    const x = xOf(n - 1) + kw - bw / 2, down = held.has(n);
    const off = assist ? (n >= K.split || snap(n)) : snap(n);
    let h = `<g class="key" data-note="${n}"><title>${esc(tip(n))}</title><rect x="${x}" y="0" width="${bw}" height="${BLACK_H}" rx="2.5" fill="${down ? '#5b63a8' : off ? '#4a4641' : '#1c1a18'}" stroke="#000" stroke-width="0.6"/>`;
    if (assist && n < K.split && !snap(n)) {
      h += keyLabel(x - 1, BLACK_H - 18, bw + 2, describe(keys[n % 12].variants[0].chord, key), { size: 8.5 });
      if (target.root === n % 12) h += badge(x + bw / 2, 5);
    }
    return h + '</g>';
  };

  // Above the keys, what each hand does, each over its own keys.
  const zone = (from, to, text) => to - from < 40 ? '' : `<path d="M ${from + 1} ${HEAD - 4} V ${HEAD - 8} H ${to - 1} V ${HEAD - 4}" fill="none" stroke="var(--dim2)" stroke-width="1"/>`
    + `<text x="${(from + to) / 2}" y="${HEAD - 9}" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--dim)" paint-order="stroke" stroke="var(--panel)" stroke-width="6">${esc(text)}</text>`;
  const leftWhites = whites.filter(n => n < K.split), lastRight = rightWhites[Math.min(6, rightWhites.length - 1)];
  const heads = !assist ? '' : (leftWhites.length ? zone(0, xOf(leftWhites.at(-1)) + kw, t('keys.left')) : '')
    + (rightWhites.length ? zone(xOf(rightWhites[0]), xOf(lastRight) + kw, t('keys.right')) : '');
  const top = assist ? HEAD : 0;
  return { svg: `<svg viewBox="-1 -1 ${width + 2} ${H + top + 2}" preserveAspectRatio="none" style="height:${H + top + 2}px">${heads}<g transform="translate(0,${top})">${whites.map(white).join('')}${notes.filter(n => BLACK_PCS.includes(n % 12) && n > notes[0]).map(black).join('')}</g></svg>`, target };
}

function modName(m, chord) {
  const id = MODIFIERS[m];
  return t('keys.mod.' + (id === 'flip' ? flipName(chord) : id));
}

// ---------------------------------------------------------------- the pill and the bar
export function renderKeys() {
  const live = K.live;
  $('#keysPill').innerHTML = `<button class="keys-open${K.open ? ' on' : ''}" data-keys="toggle" aria-expanded="${K.open}" data-tip="${esc(t('keys.pillTip'))}"><i class="activity${live.held.length ? ' on' : ''}"></i>${esc(t('keys.pill'))}</button>`
    + `<button class="keys-lock${K.inKeyOnly ? ' on' : ''}" data-keys="lock" data-tip="${esc(t('keys.lockTip'))}">${esc(t(K.inKeyOnly ? 'keys.lock.on' : 'keys.lock.off'))}</button>`;
  const bar = $('#keysBar');
  bar.hidden = !K.open;
  if (!K.open) { bar.innerHTML = ''; return; }
  if (!bar.querySelector('.keys-board')) {
    bar.innerHTML = `<div class="keys-ctl"></div><div class="keys-board"></div><button class="keys-close" data-keys="close" data-tip="${esc(t('keys.close'))}">×</button>`;
  }
  const board = bar.querySelector('.keys-board');
  const { svg, target } = drawBoard(Math.max(200, board.clientWidth || 700));
  board.innerHTML = svg;
  const assist = K.mode === 'assist';
  const splitName = K.split === 60 ? t('keys.middleC') : String(K.split);
  const about = !assist ? t(K.inKeyOnly ? 'keys.plainLocked' : 'keys.plain')
    : `<b>${esc(t(target.caption, { chord: chordSymbol(target.variants[0].chord) }))}</b>`;
  bar.querySelector('.keys-ctl').innerHTML = `<div class="seg"><button class="${assist ? 'on' : ''}" data-keys="assist" data-tip="${esc(t('keys.mode.assistTip'))}">${esc(t('keys.mode.assist'))}</button><button class="${assist ? '' : 'on'}" data-keys="plain" data-tip="${esc(t('keys.mode.plainTip'))}">${esc(t('keys.mode.plain'))}</button></div>`
    + (assist ? `<button class="keys-split${K.learning ? ' learning' : ''}" data-keys="split" data-tip="${esc(t('keys.splitTip'))}">${esc(K.learning ? t('keys.splitLearn') : t('keys.split', { note: splitName }))}</button>` : '')
    + `<div class="hint">${assist ? about : esc(about)}</div>`;
}

/** What the plugin (or the browser) reports about the keys. */
export function onKeyboard(state, { render }) {
  const before = K.live, markBefore = keyboardTarget();
  K.live = { held: state.held ?? [], root: state.root ?? -1, modifier: state.modifier ?? -1, source: state.source ?? 'none', strikes: state.strikes ?? 0 };
  if (K.live.source === 'left' && K.live.root >= 0) K.lastRoot = K.live.root;
  const struck = K.live.held.filter(n => !before.held.includes(n));
  for (const n of K.live.held) { K.seenLo = Math.min(K.seenLo, n); K.seenHi = Math.max(K.seenHi, n); }
  if (K.learning && struck.length) { K.split = struck[0]; K.learning = false; render(); return; }
  let redraw = false;
  if (struck.length && !K.open && !K.closedByHand) { K.open = true; host.setPref(KEYS_KEY + 'Open', '1'); redraw = true; }
  // The last chord played becomes a suggestion at once; nothing goes into the song by itself.
  // With a chord selected, it also stands in that chord's place until Enter or a click keeps it, or Esc drops it.
  const chord = playedChord();
  let reveal = false;
  if (chord) {
    const name = chordSymbol(chord), replacing = !!(S.sel && S.edMode === 'replace');
    if (name !== K.played?.name || (struck.length && replacing && !K.pending)) {
      K.played = { chord, name, si: S.si };
      // The right hand alone then changes the chord the left hand chose, always from its plain form: one change at a time.
      // Without the left hand it is a change of the selected chord itself (or of the one already waiting).
      if (K.live.source === 'left' && K.live.root >= 0) K.pendingRoot = K.live.root;
      else if (!K.pending) K.pendingRoot = -1;
      K.pending = replacing;
      if (!S.sel && S.mainView === 'chords') S.ghostsOpen = reveal = true;
      redraw = true;
    }
  }
  // The 🎹 mark on the stage: on the chord the right hand is changing, while it does.
  if (JSON.stringify(markBefore) !== JSON.stringify(keyboardTarget())) redraw = true;
  if (redraw) render(); else renderKeys();
  if (reveal) showBranches();
}

export function bindKeys({ render }) {
  if (DEMO) return;   // the website's demo has no MIDI keyboard
  K.open = host.getPref(KEYS_KEY + 'Open') === '1';
  const act = e => {
    const what = e.target.closest('[data-keys]')?.dataset.keys;
    if (!what) return;
    if (what === 'toggle') { K.open = !K.open; if (!K.open) K.closedByHand = true; else host.listenToMidi?.(); }
    if (what === 'close') { K.open = false; K.closedByHand = true; }
    if (what === 'lock') K.inKeyOnly = !K.inKeyOnly;
    if (what === 'assist' || what === 'plain') K.mode = what;
    if (what === 'split') { K.learning = !K.learning; renderKeys(); return; }
    host.setPref(KEYS_KEY + 'Open', K.open ? '1' : '0');
    render();
  };
  $('#keysPill').addEventListener('click', act);
  const bar = $('#keysBar');
  bar.addEventListener('click', act);
  bar.addEventListener('pointerdown', e => {
    const note = +e.target.closest('.key')?.dataset.note;
    if (!Number.isInteger(note)) return;
    e.preventDefault();
    K.pressed = note;
    host.listenToMidi?.();
    host.playKey?.(note, 0.75);
  });
  const letGo = () => { if (K.pressed != null) { host.playKey?.(K.pressed, 0); K.pressed = null; } };
  bar.addEventListener('pointerup', letGo);
  bar.addEventListener('pointerleave', letGo);
  window.addEventListener('resize', () => { if (K.open) renderKeys(); });
  host.onKeyboard?.(state => onKeyboard(state, { render }));
  if (K.open) host.listenToMidi?.();
}
