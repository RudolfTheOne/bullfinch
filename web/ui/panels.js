// HTML builders for the panels around the stage. Pure functions of the app state.

import { t } from '../i18n/strings.js';
import { atmosphere, phraseColor, colors } from './colors.js';
import { PHRASE_ICON } from '../engine/phrase.js';
import { sectionSummary } from './view-model.js';
import { sectionState, sectionBeats, SECTION_KINDS } from '../engine/song.js';
import { keyName, allKeys, keysEqual, tonicChord, keyOn, keyId, modeName, familyOf, MODES, MODE_STEPS, effectiveChord, keyPcSet } from '../engine/keys.js';
import { renderKeyMenu } from './key-menu.js';
import { noteName, midiName, pc, mod } from '../engine/pitch.js';
import { chordSymbol, chordPcs } from '../engine/chords.js';
import { GENRE_FAMILIES } from '../engine/genres.js';
import { bridgeInto, entryOf, keyLift, keyMoods, keyRelation } from '../engine/modulation.js';
import { familyName, genreName, sectionName } from './names.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = v => Math.round(v * 100);
/** Length the way the grid reads: whole bars as bars, the rest in beats ("1 bar 2 beats"). */
const lengthText = b => { const bars = Math.floor(b / 4), rest = b % 4; return [bars ? t('edit.barsLen', { n: bars }) : '', rest ? t('edit.beats', { n: rest }) : ''].filter(Boolean).join(' '); };
const level = v => v < 0.34 ? 'low' : v < 0.67 ? 'mid' : 'high';

/** Display name of a section (numbered when the kind repeats). The song is the one being rendered. */
let songOf = () => null;
export function useSongForNames(get) { songOf = get; }
export function secName(s) { const song = songOf(), i = song?.sections.indexOf(s) ?? -1; return i >= 0 ? sectionName(song, i) : (s.name || t('sec.' + s.kind)); }

// ---------------------------------------------------------------- section map
/** A MIDI clip to drag into the host, drawn with the notes it contains. */
export function renderClip(scope, label, { start, beats }, notes) {
  const own = notes.filter(n => n[0] >= start && n[0] < start + beats);
  const pitches = own.map(n => n[2]), lo = Math.min(...pitches), span = Math.max(1, Math.max(...pitches) - lo);
  const bars = own.map(([at, length, pitch]) => `<rect x="${((at - start) / beats * 100).toFixed(2)}" y="${(1 + (1 - (pitch - lo) / span) * 15).toFixed(1)}" width="${Math.max(0.3, length / beats * 100 - 0.4).toFixed(2)}" height="1.6"/>`).join('');
  return `<div class="clip" data-clip="${scope}" data-tip="${esc(t('midi.tip'))}"><span class="clip-grip">⠿</span><svg viewBox="0 0 100 18" preserveAspectRatio="none">${bars}</svg><span class="clip-label">${esc(label)}</span></div>`;
}

function renderSongClip(clips) {
  if (!clips?.notes.length) return '';
  const beats = clips.sections.reduce((sum, x) => sum + x.beats, 0);
  return `<div class="song-clip"><b>${esc(t('midi.song'))}</b> <span>${esc(t('sec.bars', { n: +(beats / 4).toFixed(1) }))}</span>${renderClip('song', t('midi.drag'), { start: 0, beats }, clips.notes)}</div>`;
}

/** clips: the compiled sequence when sections can be dragged into a host, else null. */
export function renderSectionMap(song, activeSi, playingSi, clips = null) {
  let h = '<div class="map-cards">';
  song.sections.forEach((s, i) => {
    const sum = sectionSummary(song, i);
    const st = s.chords.length ? sectionState(song, i) : null;
    const total = sum.reduce((a, x) => a + x.beats, 0) || 1;
    const W = 168, H = 30;
    let x = 0, d = '', dots = '';
    sum.forEach((p, k) => {
      const cx = 4 + ((x + p.beats / 2) / total) * (W - 8), cy = H - 4 - p.t * (H - 8);
      d += (k ? ' L' : 'M') + cx.toFixed(1) + ' ' + cy.toFixed(1);
      dots += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.6" fill="${atmosphere(p.z)}"/>`;
      x += p.beats;
    });
    let gx = 0;
    const grad = sum.length ? sum.map(p => { const a = (gx / total) * 100; gx += p.beats; return `${atmosphere(p.z)} ${a.toFixed(0)}%, ${atmosphere(p.z)} ${((gx / total) * 100).toFixed(0)}%`; }).join(', ') : '#262d42 0%, #262d42 100%';
    const lift = keyLift(song.sections[0].key, s.key);
    // Between two cards: how the second one comes in. Not before a last pass split off, which only goes on.
    const entered = i > 0 && entryOf(song, i) === i, prev = song.sections[i - 1];
    if (entered) {
      const same = keysEqual(prev.key, s.key);
      h += `<button class="sec-join${same ? '' : ' on'}" data-trans="${i}" data-tip="${esc(same ? t('trans.joinTip', { name: secName(s) }) : `${keyLong(prev.key)} → ${keyLong(s.key)} · ${bridgeNames(song, i) || t('trans.straight')}`)}">${same ? '+' : '↗'}</button>`;
    }
    const col = st ? phraseColor(st.state) : colors().drift;
    h += `<div class="sec-card${i === activeSi ? ' active' : ''}${playingSi === i ? ' playing' : ''}${lift ? ' lifted' : ''}" draggable="true" data-sec="${i}" title="${esc(t('sec.dragTip'))}">
      <div class="sec-top"><span class="sec-name">${esc(secName(s))}${s.repeats > 1 ? ` <em>×${s.repeats}</em>` : ''}</span>
        ${keysEqual(s.key, song.sections[0].key) ? '' : `<span class="key-chip${lift ? ' mod' : ''}"${entered ? ` data-trans="${i}"` : ''} data-tip="${esc(t('key.section'))}">${esc(keyLong(s.key))}${s.arrival ? ' ↗' : ''}</span>`}
        ${st ? `<span class="state-chip" style="--st:${col}" title="${esc(t('phrase.' + st.state))}">${PHRASE_ICON[st.state]}</span>` : ''}</div>
      <svg viewBox="0 0 ${W} ${H}" class="sec-curve"><line x1="0" y1="${H - 3}" x2="${W}" y2="${H - 3}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3"/>${d ? `<path d="${d}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.4"/>` : ''}${dots}</svg>
      <div class="sec-bar" style="background:linear-gradient(90deg, ${grad})"></div>
      <div class="sec-foot"><span>${s.chords.length ? esc(t('sec.bars', { n: +(sectionBeats(s) / 4).toFixed(1) })) : esc(t('sec.empty'))}</span>
        <span class="sec-tools"><button data-secmove="${i}:-1" title="${esc(t('sec.moveLeft'))}">◀</button><button data-secmove="${i}:1" title="${esc(t('sec.moveRight'))}">▶</button><button data-secdup="${i}" title="${esc(t('sec.duplicate'))}">⧉</button><button data-secdel="${i}" title="${esc(t('sec.delete'))}">✕</button></span></div>
      ${clips && s.chords.length ? renderClip(i, t('midi.drag'), clips.sections[i], clips.notes) : ''}
    </div>`;
  });
  h += `<div class="sec-add"><select id="secAdd"><option value="">${esc(t('sec.add'))}</option>${SECTION_KINDS.map(k => `<option value="${k}">${esc(t('sec.' + k))}</option>`).join('')}</select>${renderSongClip(clips)}</div></div>`;
  return h;
}

// ---------------------------------------------------------------- header controls
export function genreOptions(current) {
  const fam = current.split('.')[0];
  const famSel = GENRE_FAMILIES.map(f => `<option value="${f.id}"${f.id === fam ? ' selected' : ''}>${esc(familyName(f))}</option>`).join('');
  const f = GENRE_FAMILIES.find(x => x.id === fam) || GENRE_FAMILIES[0];
  const subSel = f.subgenres.map(s => `<option value="${s.id}"${s.id === current ? ' selected' : ''}>${esc(genreName(s))}</option>`).join('');
  return { famSel, subSel };
}

/** A key written out ("A minor"), so it is never mistaken for a chord name such as Am. */
export function keyLong(k) { return noteName(k.tonic) + ' ' + modeName(k.mode); }

// ---------------------------------------------------------------- stage head
export function renderStageHead(song, si, view, opts = {}) {
  const s = song.sections[si];
  return `<div class="sh-left">
      ${renderKeyMenu(s.key, !!opts.modeMenu)}
      <button class="toggle small check${opts.keyScope === 'song' ? ' on' : ''}" data-keyscope="1" role="checkbox" aria-checked="${opts.keyScope === 'song'}" title="${esc(t('key.transposeTip'))}">${opts.keyScope === 'song' ? '☑' : '☐'} ${esc(t('key.transposeSong'))}</button>
      <label class="mini reps">${esc(t('sec.repeats'))} <button data-rep="-1">−</button><b>×${s.repeats}</b><button data-rep="1">+</button></label>
      ${renderEntry(song, si)}
    </div>`;
}

/** Texture of the section, in the corner the sloping stage leaves free. */
export function renderTexture(section) {
  return `<span data-tip="${esc(t('tex.tip'))}">${esc(t('sec.texture'))}</span><div class="seg">${[0, 1, 2].map(v => `<button class="${(section.texture ?? 1) === v ? 'on' : ''}" data-sectex="${v}">${esc(t('tex.' + v))}</button>`).join('')}</div>`;
}

// ---------------------------------------------------------------- chord editor
export function renderEditor(node, opts) {
  if (!node) return opts.empty ? `<div class="ed-empty">${esc(t('stage.empty'))}</div>` : '';
  const col = atmosphere(node.z);
  const kind = node.bridge ? t('edit.bridge') : node.kind === 'borrowed' ? t('edit.borrowed') : node.kind === 'secondary' ? t('edit.secondary') : node.outOfKey ? t('edit.outOfKey') : '';
  const bar = Math.floor(node.startBeat / 4) + 1, beat = (node.startBeat % 4) + 1;
  const notes = node.voicing ? [node.voicing.bass, ...node.voicing.upper].map(m => midiName(m, node.spell)).join(' ') : '';
  const chordTex = node.chord.tex;
  const texOpts = [['inherit', t('tex.inherit')], ...[0, 1, 2].map(v => [String(v), t('tex.' + v)])];
  return `<div class="ed-row">
    <div class="ed-title" title="${esc(t('edit.bar', { bar, beat }))} · ${esc(t('edit.notes'))}: ${esc(notes)}"><span class="ed-dot" style="background:${col}"></span><strong>${esc(node.name)}</strong><span class="ed-roman">${esc(node.roman)}</span>
      ${kind ? `<span class="badge">${esc(kind)}</span>` : ''}<span class="badge${node.dramatic ? ' crimson' : ''}" data-tip="${esc(t('edit.tension', { v: pct(node.tension) }))} / 100">${esc(t('edit.tensionW', { w: t('lvl.' + level(node.tension)) }))}</span>
      <span class="badge" data-tip="${esc(t('edit.brightness', { v: pct(node.z) }))} / 100 · ${esc(t('edit.brightTip'))}">${esc(t('edit.brightW', { w: t('lvlB.' + level(node.z)) }))}</span>
    </div>
    <div class="ed-actions">
      <span class="seg ed-mode"><button class="${opts.mode === 'replace' ? 'on' : ''}" data-edmode="replace">${esc(t('edit.change'))}</button><button class="${opts.mode === 'insert' ? 'on' : ''}" data-edmode="insert">${esc(t('edit.insert'))}</button></span>
      <label class="mini">${esc(t('edit.length'))} <button data-len="-1">−</button><b>${esc(lengthText(node.beats))}</b><button data-len="1">+</button></label>
      <label class="mini" title="${esc(t('tex.tip'))}">${esc(t('edit.texture'))} <select id="chordTex">${texOpts.map(([v, l]) => `<option value="${v}"${(chordTex == null ? 'inherit' : String(chordTex)) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <span class="mini">${esc(t('edit.pattern'))} <button class="ed-pattern" data-patternmenu="1" aria-expanded="${!!opts.patternMenu}" data-tip="${esc(t('edit.patternTip'))}"><span>${esc(opts.pattern ?? t('tex.inherit'))}</span> ▾</button></span>
      <button class="danger" data-act-delete="1">${esc(t('edit.delete'))}</button>
    </div></div>`;
}

/**
 * Replacements for the selected chord, in a small pop-up right under it on the stage.
 * Pointing at one shows and plays it in place of the chord; a click swaps it in.
 */
export function renderChordPop(node, alts, hoverIdx, pending = -1) {
  if (!node || !alts?.length) return '';
  const hint = pending >= 0 ? t('pop.keepHint', { played: alts[pending].name, chord: node.name }) : t('pop.hint');
  return `<div class="pop-head"><span>${esc(t('pop.title', { chord: node.name }))}</span><span class="pop-hint${pending >= 0 ? ' keep' : ''}">${esc(hint)}</span></div>
    <div class="pop-chips">${alts.map((r, i) => {
      const c = atmosphere(r.z);
      return `<button class="alt-chip${r.dramatic ? ' dramatic' : ''}${hoverIdx === i ? ' hover' : ''}" draggable="true" data-alt="${i}" data-tip="${esc(reasonText(r))}"><span class="alt-dot" style="background:${c}"></span>${r.midi ? '<span class="sug-midi">🎹</span>' : ''}<b>${esc(r.name)}</b><span class="alt-tag">${esc(r.analysis.label)}</span></button>`;
    }).join('')}</div>`;
}

// ---------------------------------------------------------------- suggestions panel
const KEEP_GLYPH = ['', '—', '=', '≡', '≣'];
export function reasonText(r) {
  let s = t(r.reason.key, r.reason.params);
  // The same sign as the bars on the stage and in the piano roll: one bar per common tone.
  if (r.reason.keeps?.length) s += ' ' + t('reason.keeps', { notes: r.reason.keeps.join(', '), glyph: KEEP_GLYPH[Math.min(4, r.reason.keeps.length)] });
  return s;
}

/**
 * One list of cards for the stage ghosts. mode 'replace': alternatives for the selected chord;
 * mode 'insert': chords for the new place. Same indices as the ghosts on the stage.
 */
export function renderSuggestPanel(list, { mode, title, sub, current, hoverIdx }) {
  let h = `<div class="panel-sub"${sub ? ` data-tip="${esc(sub)}"` : ''}>${esc(title)}</div>`;
  h += `<div class="sug-list">`;
  list.forEach((r, i) => {
    const c = atmosphere(r.z);
    h += `<div class="sug${hoverIdx === i ? ' hover' : ''}" data-sug="${i}" draggable="true">
      <div class="sug-top"><span class="sug-gem" style="--g:${c}" data-sus="${r.sus ? 1 : 0}" data-dr="${r.dramatic ? 1 : 0}"></span>${r.midi ? `<span class="sug-midi" data-tip="${esc(t('sug.midiTip'))}">🎹</span>` : ''}<strong>${esc(r.name)}</strong><span class="sug-roman">${esc(r.analysis.label)}</span>
      <span class="sug-bar"><i style="width:${pct(r.score)}%;background:${c}"></i></span>
      <button class="sug-play" data-sugplay="${i}" title="${esc(t('sug.play'))}">▶</button><button class="sug-insert" data-sugins="${i}">${esc(t(mode === 'replace' ? 'sug.replace' : 'sug.insert'))}</button></div>
      <div class="sug-why">${esc(reasonText(r))}</div></div>`;
  });
  return h + `</div>`;
}

/**
 * The rest of the candidate pool, under the best suggestions and in the same row format, grouped by
 * kind. A field at the end takes any chord typed by name.
 */
const MORE_KINDS = ['diatonic', 'colour', 'borrowed', 'secondary', 'chromatic'];
export function renderMorePanel(list, { open, hoverIdx, mode, typed = '', typedError = false }) {
  let h = '';
  if (list?.length) {
    {
      const groups = {};
      list.forEach((r, i) => {
        const k = r.sus ? 'colour' : MORE_KINDS.includes(r.analysis.kind) ? r.analysis.kind : 'chromatic';
        (groups[k] ||= []).push([r, i]);
      });
      h += `<div class="more-list">`;
      for (const k of MORE_KINDS) {
        if (!groups[k]) continue;
        h += `<div class="more-group"><div class="more-head" data-tip="${esc(t('sug.kindWhy.' + k))}"><b>${esc(t('sug.kind.' + k))}</b></div>`;
        for (const [r, i] of groups[k]) {
          const c = atmosphere(r.z);
          h += `<div class="more-row${hoverIdx === i ? ' hover' : ''}" data-more="${i}" draggable="true" data-tip="${esc(reasonText(r))}">`
            + `<span class="sug-gem" style="--g:${c}" data-sus="${r.sus ? 1 : 0}" data-dr="${r.dramatic ? 1 : 0}"></span><strong>${esc(r.name)}</strong><span class="sug-roman">${esc(r.analysis.label)}</span>`
            + `<span class="sug-bar"><i style="width:${pct(r.score)}%;background:${c}"></i></span>`
            + `<button class="sug-play" data-moreplay="${i}" data-tip="${esc(t('sug.play'))}">▶</button><span class="more-act">${esc(t(mode === 'replace' ? 'sug.replace' : 'sug.insert'))}</span></div>`;
        }
        h += `</div>`;
      }
      h += `</div>`;
    }
  }
  h += `<form class="chord-type" data-chordtype="1"><input id="chordType" autocomplete="off" spellcheck="false" placeholder="${esc(t('sug.typePh'))}" value="${esc(typed)}"${typedError ? ' class="err"' : ''}>`
    + `<button type="submit">${esc(t(mode === 'replace' ? 'sug.replace' : 'sug.insert'))}</button></form>`
    + (typedError ? `<div class="panel-note err">${esc(t('sug.typeErr'))}</div>` : '');
  return h;
}

// ---------------------------------------------------------------- modulation panel
/** Where a key's tonic sits in another key, by letter: G♯ minor in A minor = ♯vii, G minor = vii, B♭ = ♭II. */
function tonicDegree(from, k) {
  const i = mod(k.tonic.l - from.tonic.l, 7);
  const acc = mod(pc(k.tonic) - pc(from.tonic) - MODE_STEPS[familyOf(from)][i] + 6, 12) - 6;
  const rn = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i];
  return (acc < 0 ? '♭'.repeat(-acc) : '♯'.repeat(acc)) + (familyOf(k) === 'minor' ? rn.toLowerCase() : rn);
}
/** In the key by sound, however it is spelled: D♭ belongs to F♯. */
const soundsInKey = (ch, key) => chordPcs(ch).every(p => keyPcSet(key).has(p));
/** The dominant key (same mode, a fifth up): its relative also counts as closely related. */
function dominantKeyOf(k) { return keyOn(pc(k.tonic) + 7, k.mode); }
/** Sharp side first, then flat side, nearest first: 1, -1, 2, -2 … steps around the circle of fifths. */
function sideOf(from, k) { const d = mod((pc(k.tonic) - pc(from.tonic)) * 7, 12); return d <= 6 ? d * 2 : (12 - d) * 2 + 1; }

// ---------------------------------------------------------------- how a section comes in
const bridgeNames = (song, si) => bridgeInto(song, si).map(c => chordSymbol(effectiveChord(c, song.sections[si - 1].key, song.sections[si - 1].texture))).join(' → ');

/** The button by the key of the section: how it comes in after the one before. Nothing for the first section. */
function renderEntry(song, si) {
  const at = entryOf(song, si), s = song.sections[at], prev = song.sections[at - 1];
  if (!prev) return '';
  const same = keysEqual(prev.key, s.key);
  const text = same ? t('trans.button') : t('trans.buttonFrom', { key: keyLong(prev.key), how: bridgeNames(song, at) || t('trans.straight') });
  return `<button class="small trans-btn${same ? '' : ' on'}" data-trans="${at}" data-tip="${esc(t('trans.buttonTip', { name: secName(s), prev: secName(prev) }))}">${esc(text)} ▾</button>`;
}

const MOOD_ICON = { same: '=', lift: '↑', brighter: '☀', darker: '☾', surprise: '⚡', own: '•' };
/** The transition window for section si. */
export function renderTransition(song, si, smooth) {
  const s = song.sections[si], prev = song.sections[si - 1], same = keysEqual(prev.key, s.key), chords = bridgeNames(song, si);
  const moods = keyMoods(prev.key), known = moods.some(m => keysEqual(m.key, s.key));
  if (!known) moods.push({ id: 'own', key: s.key });
  const row = m => `<button class="trans-row${keysEqual(m.key, s.key) ? ' on' : ''}" data-mood="${m.id}" aria-pressed="${keysEqual(m.key, s.key)}"><i>${MOOD_ICON[m.id]}</i><b>${esc(t('trans.' + m.id))}</b><span>${esc(t('trans.' + m.id + 'Why'))}</span><em>${esc(keyLong(m.key))}</em></button>`;
  const can = !same && prev.chords.length > 0, on = same ? smooth ?? true : !!chords;
  return `<div class="trans-title">${esc(secName(prev))} (${esc(keyLong(prev.key))}) → ${esc(secName(s))}</div><b class="trans-ask">${esc(t('trans.ask', { name: secName(s) }))}</b>
    ${moods.map(row).join('')}
    <div class="trans-foot"><button class="toggle check${on && prev.chords.length ? ' on' : ''}" data-smooth="1" role="checkbox" aria-checked="${on}"${can ? '' : ' disabled'} data-tip="${esc(t('trans.smoothTip', { prev: secName(prev) }))}">${on && prev.chords.length ? '☑' : '☐'} ${esc(t('trans.smooth'))}${chords ? ` <span>(${esc(chords)})</span>` : ''}</button>
      <button class="small" data-transmore="1" data-tip="${esc(t('trans.moreTip'))}">${esc(t('trans.more'))}</button><button class="small primary" data-transdone="1" data-tip="${esc(t('trans.doneTip'))}">${esc(t('trans.done'))}</button></div>`;
}

const PATH_ORDER = ['direct', 'pivot', 'commonTone', 'mixture', 'mediant', 'dominant', 'iiV'];
/** All keys and all ways into section si. picking: the keys are open although one is chosen. */
export function renderModPanel(song, si, target, paths, picking) {
  const s = song.sections[si];
  const prev = song.sections[si - 1];
  let h = `<button class="small mod-back" data-modback="1">‹ ${esc(t('tab.suggest'))}</button><div class="panel-sub">${esc(prev ? `${secName(prev)} (${keyLong(prev.key)}) → ${secName(s)}${target ? ` (${keyLong(target)})` : ''}` : secName(s))}</div>`;
  if (!prev) h += `<p class="hint">${esc(t('mod.first'))}</p>`;
  if (s.arrival) h += `<div class="mod-current">${esc(t('sec.arrival', { path: t('mod.path.' + s.arrival.path) }))} <button data-modremove="1">${esc(t('mod.remove'))}</button></div>`;
  const from = prev ? prev.key : s.key;
  // Keys grouped the way a musician thinks of them: closely related (relative, then the dominant and
  // subdominant keys each with its relative), the parallel key, then the rest by distance around the
  // circle of fifths. Each key shows where its tonic sits in the current key (III, v, ♭II …) and how many
  // scale notes change (▮). Relation words are in the tooltip, not on screen.
  const modes = MODES.filter(m => m !== 'major' && m !== 'minor').map(m => keyOn(pc(from.tonic), m));
  const others = [...allKeys(), ...modes].filter(k => !keysEqual(k, from));
  const related = others.filter(k => keyRelation(from, k) !== 'parallel' && keyLift(from, k) <= 1 && soundsInKey(tonicChord(k), from));
  const relOrder = k => { const r = keyRelation(from, k); return r === 'relative' ? 0 : r === 'dominant' ? 1 : r === 'subdominant' ? 3 : (soundsInKey(tonicChord(k), dominantKeyOf(from)) ? 2 : 4); };
  related.sort((x, y) => relOrder(x) - relOrder(y));
  const parallel = others.filter(k => keyRelation(from, k) === 'parallel');
  const rest = others.filter(k => !related.includes(k) && !parallel.includes(k))
    .sort((x, y) => keyLift(from, x) - keyLift(from, y) || sideOf(from, x) - sideOf(from, y));
  const cell = k => {
    const lift = keyLift(from, k), rel = keyRelation(from, k), sel = target && keysEqual(target, k);
    const deg = tonicDegree(from, k);
    return `<button class="key-btn${sel ? ' on' : ''}${keysEqual(k, s.key) ? ' current' : ''}" data-modkey="${keyId(k)}" data-tip="${esc(keyLong(k))}${rel === 'distant' ? '' : ' · ' + esc(t('mod.rel.' + rel))} · ${esc(t('mod.lift', { n: lift }))}">`
      + `<b>${esc(keyName(k))}</b><span class="rel">${esc(deg)}</span><span class="lift">${'▮'.repeat(lift)}${'▯'.repeat(Math.max(0, 5 - lift))}</span></button>`;
  };
  const chosen = target && paths && prev;
  if (chosen && !picking) h += `<button class="small" data-modpick="1">${esc(t('mod.changeKey'))}</button>`;
  else h += `<div class="mod-step">${esc(t('mod.pickKey'))}</div>`
    + `<div class="key-legend"><span class="lift">▮</span> ${esc(t('mod.liftKey', { key: keyLong(from) }))}</div>`
    + `<div class="key-group">${esc(t('mod.grp.related'))}</div><div class="key-grid">${related.map(cell).join('')}</div>`
    + `<div class="key-group">${esc(t('mod.grp.parallel'))}</div><div class="key-grid">${parallel.map(cell).join('')}</div>`
    + `<div class="key-group">${esc(t('mod.grp.rest'))}</div><div class="key-grid">${rest.map(cell).join('')}</div>`;
  if (chosen && !picking) {
    h += `<div class="mod-step">${esc(t('mod.pickPath'))}</div><div class="path-cards">`;
    const sorted = [...paths].sort((a, b) => PATH_ORDER.indexOf(a.id) - PATH_ORDER.indexOf(b.id));
    const inUse = p => keysEqual(target, s.key) && (s.arrival?.path ?? 'direct') === p.id;
    for (const p of sorted) {
      const i = paths.indexOf(p);
      h += `<div class="path-card${p.available ? '' : ' off'}${inUse(p) ? ' used' : ''}" data-path="${i}">
        <div class="path-top"><strong>${esc(t('mod.path.' + p.id))}</strong>${p.available ? `<span class="sug-bar"><i style="width:${pct(p.score)}%"></i></span>` : `<span class="badge">${esc(t('mod.unavailable'))}</span>`}</div>
        <div class="path-chords">${p.available ? (p.bridge.length ? p.bridge.map(c => `<span class="chip">${esc(chordSymbol(c))}</span>`).join('<span class="arrow">→</span>') + `<span class="arrow">→</span><span class="chip home">${esc(keyName(target))}</span>` : `<span class="chip home">${esc(keyName(target))}</span>`) : ''}</div>
        <div class="sug-why">${esc(t(p.reason.key, p.reason.params))}</div>
        ${p.available ? `<div class="path-actions"><button data-pathplay="${i}">${esc(t('mod.preview'))}</button>${inUse(p) ? `<span class="badge">${esc(t('mod.inUse'))}</span>` : `<button class="primary" data-pathapply="${i}">${esc(t('mod.apply'))}</button>`}</div>` : ''}
      </div>`;
    }
    h += `</div>`;
  }
  return h;
}

// ---------------------------------------------------------------- updates
/** state = what host.onUpdate reports. Looking for a new version and installing it are two separate clicks. */
export function renderUpdate(u) {
  const button = (action, key) => `<button data-update="${action}" data-keepopen="1">${esc(t(key))}</button>`;
  const latest = { version: u.latest };
  const head = `<hr><b>Bullfinch ${esc(u.version)}</b>`;
  switch (u.stage) {
    case 'checking': return `${head}<p>${esc(t('update.checking'))}</p>`;
    case 'upToDate': return `${head}<p>${esc(t('update.upToDate'))}</p>${button('check', 'update.again')}`;
    case 'available': return `${head}<p>${esc(t('update.available', latest))}</p>${u.notes ? `<p class="update-notes">${esc(u.notes)}</p>` : ''}`
      + (u.canInstall ? `${button('install', 'update.install')}<p>${esc(t('update.installHow'))}</p>` : button('page', 'update.page'));
    case 'downloading': return `${head}<p>${esc(t('update.downloading', latest))}</p><progress value="${u.progress}" max="1"></progress>`;
    case 'installed': return `${head}<p>${esc(t('update.installed', latest))}</p>`;
    case 'failed': return `${head}<p>${esc(t('update.problem.' + u.problem))}</p>${button('check', 'update.again')}${u.problem === 'unpublished' ? '' : button('page', 'update.page')}`;
    default: return `${head}${button('check', 'update.check')}`;
  }
}

// ---------------------------------------------------------------- status bar
export function renderStatus(song, si, view, extra) {
  let h = '';
  h += `<span>${esc(t('status.key', { key: keyLong(view.section.key) }))}</span><span>${esc(t('status.length', { bars: +(view.totalBeats / 4).toFixed(2) }))}</span>`;
  if (extra.message) h += `<span class="st-msg">${esc(extra.message)}</span>`;
  return h;
}
