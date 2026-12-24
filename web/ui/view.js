// Draws the state: the whole window, or only the part that has changed.

import { t } from '../i18n/strings.js';
import { patternName } from './names.js';
import { keyboardTarget, pendingIndex, renderKeys, syncKeyboard } from './keys.js';
import { renderCircle, renderGrid } from './palette.js';
import { esc, genreOptions, renderChordPop, renderEditor, renderModPanel, renderMorePanel, renderSectionMap, renderStageHead, renderStatus, renderSuggestPanel, renderTexture, renderTransition, secName, useSongForNames } from './panels.js';
import { ownPattern, renderPatternMenu, renderPatterns, renderViewBar } from './patterns.js';
import { renderRoll, rollHeight, rollPlayhead } from './pianoroll.js';
import { renderSampler } from './sampler.js';
import { FRONT, GEO, makeGeometry, renderStage, slotSpan, stagePlayhead } from './scene.js';
import { sectionView, stageNodes } from './view-model.js';
import { brightness, brightnessToZ } from '../engine/brightness.js';
import { QUALITIES, chordSymbol } from '../engine/chords.js';
import { analyze, effectiveChord, inKey, keysEqual, tonicChord } from '../engine/keys.js';
import { entryOf, pathsInto } from '../engine/modulation.js';
import { eff, roughVoicings, voiceSong } from '../engine/song.js';
import { isDramatic, tension as tensionOf } from '../engine/tension.js';
import { $, S, clampSel, clips, host, prof, redo, sec, songEnded, undo } from './state.js';
import { computeSuggestions, findNode } from './suggestions.js';

useSongForNames(() => S.song);

/** Tells the plugin what to play with the host's transport. */
function syncPlayback() {
  if (S.playMode === 'section') S.playTarget = S.si;
  host.setPlayback({ mode: S.playMode, section: S.playTarget ?? S.si, follow: S.follow, waiting: S.waiting, repeat: S.repeat, piano: S.piano, sound: S.sound });
}

export function render() {
  if (S.view === 'sampler') { $('#app').classList.add('hidden'); $('#sampler').classList.remove('hidden'); renderSamplerView(); return; }
  $('#app').classList.remove('hidden'); $('#sampler').classList.add('hidden');
  clampSel();
  syncPlayback();
  syncKeyboard();
  renderTransitionPop();
  renderHeader();
  renderKeys();
  $('#sectionMap').innerHTML = renderSectionMap(S.song, S.si, S.play ? S.si : null, clips());
  drawViewBar();
  $('#sectionMap').hidden = !S.mapOpen;
  $('.work').classList.toggle('no-side', !S.sideOpen);
  $('#sideShow').hidden = S.sideOpen;
  const patterns = S.mainView === 'patterns';
  $('.work').hidden = patterns;
  $('#patterns').hidden = !patterns;
  if (patterns) { renderPatternView(); return; }
  if (S.ghostsOpen || S.tab === 'suggest' || S.sel) computeSuggestions();
  renderMain();
  renderSide();
}

/** Index of the section the transition window is about, or -1. */
export const transitionAt = () => S.trans ? S.song.sections.findIndex(s => s.id === S.trans.id) : -1;

export function renderTransitionPop() {
  const pop = $('#transPop'), si = transitionAt();
  if (si < 1) S.trans = null;
  pop.hidden = !S.trans;
  if (!S.trans) { pop.innerHTML = ''; return; }
  pop.innerHTML = renderTransition(S.song, si, S.trans.smooth);
  const { left, top, bottom } = S.trans.at, w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.round(Math.max(8, Math.min(left, window.innerWidth - w - 8))) + 'px';
  pop.style.top = Math.round(bottom + 6 + h <= window.innerHeight ? bottom + 6 : Math.max(8, top - 6 - h)) + 'px';
}

export function renderHeader() {
  const { famSel, subSel } = genreOptions(S.song.genre);
  $('#genreFam').innerHTML = famSel;
  $('#genreSub').innerHTML = subSel;
  const hostTempo = S.transport?.bpm;
  // With a host the tempo belongs to it, so the field would only repeat what the host already shows.
  $('.tempo').hidden = !!hostTempo;
  $('#tempo').value = S.song.tempo;
  $('#followBtn').hidden = !host.isPlugin;
  $('#followBtn').textContent = t(S.follow ? 'follow.on' : 'follow.off');
  $('#followBtn').classList.toggle('on', S.follow);
  // Without a DAW there is nobody to send MIDI to.
  $('#soundSel').innerHTML = ['piano', 'warm-keys', ...(host.isPlugin ? ['midi'] : [])].map(id => `<option value="${id}">${esc(t('sound.' + id))}</option>`).join('');
  $('#soundSel').value = S.piano || !host.isPlugin ? S.sound : 'midi';
  $('#soundSel').title = t(host.isPlugin ? 'sound.tip' : 'sound.tipBrowser');
  $('#mapBtn').innerHTML = `<i class="chevron"></i>${esc(t('map.name'))} <small>${esc(t('map.count', { n: S.song.sections.length }))}</small>`;
  $('#mapBtn').classList.toggle('on', S.mapOpen);
  $('#mapBtn').setAttribute('aria-expanded', S.mapOpen);
  $('#repeatBtn').textContent = t(S.repeat ? 'repeat.on' : 'repeat.off');
  $('#repeatBtn').classList.toggle('on', S.repeat);
  $('#hoverBtn').textContent = t(S.hover ? 'hover.on' : 'hover.off');
  $('#hoverBtn').classList.toggle('on', S.hover);
  $('#playSec').classList.toggle('on', S.play ? S.play.mode === 'section' : host.isPlugin && S.follow && S.playMode === 'section');
  $('#playSong').classList.toggle('on', S.play ? S.play.mode === 'song' : host.isPlugin && S.follow && S.playMode === 'song');
  // Both labels share one cell and only one shows: the button keeps the width of the longer, so nothing beside it moves.
  const both = (el, playing, idle) => { el.innerHTML = [idle, 'transport.stop'].map(k => `<span class="lbl${(k === 'transport.stop') === playing ? ' on' : ''}">${esc(t(k))}</span>`).join(''); };
  both($('#playSec'), S.play?.mode === 'section', 'transport.loop');
  both($('#playSong'), S.play?.mode === 'song', 'transport.song');
  [...$('#snapSel').options].forEach(o => { o.textContent = t('stage.snap.' + o.value); });
  $('#undoBtn').disabled = !undo.length; $('#redoBtn').disabled = !redo.length;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll('.view-tab').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
}

function geometryFor(view) {
  const scroll = $('#stageScroll');
  const inserting = S.ghostsOpen && !(S.sel && S.edMode === 'replace');
  const after = inserting ? findNode(view, S.sel) : null;
  const from = after ? after.startBeat + after.beats : view.totalBeats;
  const rightPad = inserting && from >= view.totalBeats ? 24 : view.nextPort ? 185 : 150;
  const avail = (scroll?.clientWidth || 1000) - GEO.ox - GEO.dxz - rightPad - (view.prevPort ? 70 : 0);
  const total = Math.max(view.totalBeats + (inserting ? (prof().beatsPerChord || 4) + 2 : 0), 8);
  const ppb = S.zoom ?? Math.max(8, Math.min(56, avail / total));   // without a zoom the whole section fits
  const slot = inserting ? slotSpan(prof().beatsPerChord || 4, ppb, Math.max(5, S.ghostList.length)) : 0;
  const extra = (Math.max(view.totalBeats + slot, 8) - Math.max(view.totalBeats, 8)) * ppb;
  const build = height => makeGeometry({ ppb, totalBeats: view.totalBeats, chords: view.body.length, rightPad, height, lift: view.lift, extraRight: extra, lead: view.prevPort ? Math.max(2.4, 70 / ppb) : 0 });
  const room = stageRoom(), first = build(room);
  const g = build(Math.max(STAGE.least, room - (first.height - room)));   // the slope of the floor adds to the height asked for
  if (inserting) g.branches = { from, to: from + slot };
  return g;
}

/** Scrolls only as far as needed to show the suggestions on the stage together with the chord they follow. */
export function showBranches() {
  const g = S.geometry, scroll = $('#stageScroll');
  if (!g.branches) return;
  const before = [...S.viewModel.body].reverse().find(n => n.startBeat < g.branches.from);
  const least = g.P(g.branches.to, 1.08).x + 12 - scroll.clientWidth;
  const most = before ? g.P(before.startBeat + before.beats / 2, 0).x - 60 : 0;
  scroll.scrollLeft = Math.min(most, Math.max(least, scroll.scrollLeft));
}

const STAGE = { least: 150, most: 640 };
let editorHeight = 82;   // until a chord has been selected
/** What the window leaves for the stage once the whole piano roll is in view: only then does the stage grow. */
function stageRoom() {
  const box = id => $(id).offsetHeight, editor = $('#editor');
  // The editor comes and goes with the selection; its place is always kept, so that the stage stays still.
  if (editor.querySelector('.ed-row')) editorHeight = outerHeight(editor);
  const others = document.querySelector('.stage-head').offsetHeight + box('#stageLegend') + box('#rollHead') + editorHeight;
  return Math.round(Math.max(STAGE.least, Math.min(STAGE.most, $('.center').clientHeight - others - rollHeight(voiceSong(S.song)) - 8)));
}
const outerHeight = el => { const style = getComputedStyle(el); return el.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom); };

function drawViewBar() {
  const section = sec(), own = clips();
  $('#viewBar').innerHTML = renderViewBar({ song: S.song, section, view: S.mainView, nodes: sectionView(S.song, S.si).body,
    clip: own && !S.mapOpen && section.chords.length ? { range: own.sections[S.si], notes: own.notes } : null });
}

/** What a chosen pattern is for: the section, or one of its chords. */
export const patternTarget = () => sec().chords[S.patternChord] ?? sec();

export function patternState(target = S.patternChord) {
  const section = sec(), at = target ?? 0, voicing = voiceSong(S.song)[S.si].body[at];
  return { song: S.song, section, kind: S.patternKind, filter: S.patternFilter, favourites: S.favourites, canAdd: !!host.openPatternsFolder,
    target, chordNames: section.chords.map(c => chordSymbol(eff(c, section))),
    preview: voicing ? { voicing, context: { chord: eff(section.chords[at], section), key: section.key } } : null };
}

function renderPatternView() {
  $('#chordPop').hidden = $('#patternPop').hidden = true;
  const scrolled = $('#patterns .busy-cols')?.scrollTop ?? 0, typing = document.activeElement?.id === 'patternSearch' ? document.activeElement.selectionStart : null;
  $('#patterns').innerHTML = renderPatterns(patternState());
  $('#patterns .busy-cols').scrollTop = scrolled;
  if (typing != null) { const field = $('#patternSearch'); field.focus(); field.setSelectionRange(typing, typing); }
  $('#status').innerHTML = renderStatus(S.song, S.si, sectionView(S.song, S.si), { anchors: 0, message: statusMessage() });
}

const statusMessage = () => S.play ? t(S.play.mode === 'section' ? 'transport.playingSection' : 'transport.playingSong', { name: secName(sec()) }) : songEnded() ? t('follow.ended') : S.waiting && S.transport?.playing ? t('follow.waiting') : S.message;

export function renderMain() {
  if (S.mainView === 'patterns') { renderPatternView(); return; }
  const view = sectionView(S.song, S.si);
  view.homeZ = brightnessToZ(brightness(effectiveChord(tonicChord(sec().key), sec().key, sec().texture), sec().key), sec().key);
  S.viewModel = view;
  // Everything of a fixed height first: the stage takes what is left.
  $('#stageHead').innerHTML = renderStageHead(S.song, S.si, view, { keyScope: S.keyScope, modeMenu: S.modeMenu });
  $('#textureBox').innerHTML = renderTexture(sec());
  const selNode = findNode(view, S.sel);
  const legendKeys = ['drama', 'bass', 'dim', 'home', 'drag'];
  $('#stageLegend').innerHTML = legendKeys.map(k => `<span data-tip="${esc(t('legend.' + k).replace(/<[^>]+>/g, ''))}">${t('legendS.' + k)}</span>`).join('');
  $('#editor').innerHTML = renderEditor(selNode, { empty: !view.body.length, mode: S.edMode, patternMenu: S.patternMenu, pattern: selNode && patternName(ownPattern(selNode.chord, sec())) });
  $('#rollHead').innerHTML = `<strong>🎹 ${esc(t('roll.title'))}</strong><button class="small" data-smoothvoices="1"${roughVoicings(S.song, S.si) ? '' : ' disabled'} data-tip="${esc(t('roll.smoothTip'))}">${esc(t('roll.smooth'))}</button>${view.body.length ? `<span class="roll-hint">${esc(t('roll.hint'))}</span>` : ''}<span class="legend"><span class="help" data-tip="${esc(t('roll.legend.anchorTip'))}"><i class="lg anchor"></i>${esc(t('roll.legend.anchor'))}</span><i class="lg step"></i>${esc(t('roll.legend.step'))}<i class="lg leap"></i>${esc(t('roll.legend.leap'))}</span>`;
  S.geometry = geometryFor(view);
  syncViewCtl();
  drawStage();
  placeChordPop(selNode);
  placePatternPop();
  drawRoll();
}

/** Snap and zoom live outside the re-rendered parts, so dragging the slider is never interrupted. */
function syncViewCtl() {
  const z = $('#zoom');
  if (document.activeElement !== z) z.value = S.geometry.ppb;
  $('#snapSel').value = String(S.snap);
}

export function redrawZoom() {
  S.geometry = geometryFor(S.viewModel);
  drawStage();
  drawRoll();
}

/** The replacement pop-up under the selected chord (replace mode only). */
export function placeChordPop(node) {
  const pop = $('#chordPop');
  const html = S.sel && S.edMode === 'replace' && !S.play && !S.patternMenu ? renderChordPop(node, S.ghostList, S.hoverGhost ?? pendingIndex(), pendingIndex()) : '';
  if (!html) { pop.hidden = true; pop.innerHTML = ''; return; }
  pop.innerHTML = html; pop.hidden = false;
  // Under the floor's front edge at the chord's x: it never covers the chord or its neighbours' crystals.
  const g = S.geometry, svg = $('#stage svg'), wrap = $('#stageScroll');
  const r = svg.getBoundingClientRect(), w = wrap.getBoundingClientRect();
  const front = g.P(node.startBeat + node.beats / 2, FRONT);
  const pw = pop.offsetWidth;
  let x = r.left + front.x - pw / 2;
  x = Math.max(w.left + 6, Math.min(x, w.right - pw - 6));
  pop.style.left = Math.round(x) + 'px';
  pop.style.top = Math.round(r.top + front.y + 26) + 'px';
  pop.style.visibility = r.left + front.x < w.left || r.left + front.x > w.right ? 'hidden' : '';
}

/** The patterns for the selected chord, above the editor. */
function placePatternPop() {
  const pop = $('#patternPop');
  S.patternMenu &&= !!S.sel;
  pop.hidden = !S.patternMenu;
  if (!S.patternMenu) { pop.innerHTML = ''; return; }
  const scrolled = pop.scrollTop, editor = $('#editor').getBoundingClientRect();
  pop.innerHTML = renderPatternMenu(patternState(S.sel.idx));
  // On the side of the stage away from the chord, so that the chord stays in view.
  const gem = document.querySelector('#stage .gem.sel')?.getBoundingClientRect(), left = gem && gem.left > (editor.left + editor.right) / 2;
  pop.style.left = Math.round(left ? editor.left : editor.right - pop.offsetWidth) + 'px';
  pop.style.bottom = Math.round(window.innerHeight - editor.top + 6) + 'px';
  pop.style.maxHeight = Math.round(Math.min(460, editor.top - 20)) + 'px';
  pop.scrollTop = scrolled;
}

export function drawStage() {
  const view = S.viewModel, g = S.geometry;
  const replacing = !!(S.sel && S.edMode === 'replace');
  const showGhosts = S.ghostsOpen && !S.play && !replacing;
  const empty = !view.body.length;
  const hovered = S.hoverGhost != null ? S.ghostList[S.hoverGhost] : null, kb = pendingIndex();
  $('#stage').innerHTML = renderStage({
    view, geometry: g, sel: S.sel,
    ghosts: showGhosts ? S.ghostList : null,
    ghostFrom: showGhosts ? (S.sel || (empty ? { part: 'port', idx: -1 } : lastRef(view))) : null,
    mode: S.sel ? S.edMode : 'insert',
    preview: replacing && !S.play ? (hovered ? previewOf(hovered) : kb >= 0 ? previewOf(S.ghostList[kb]) : S.palPreview) : null,
    previewKeep: !hovered && kb >= 0,
    playing: S.playing, playBeat: S.playBeat, hoverGhost: S.hoverGhost,
    appendable: !S.ghostsOpen && !S.play, keyboardOn: keyboardTarget(),
  });
}

export function drawRoll() {
  const view = S.viewModel, g = S.geometry;
  const nodes = stageNodes(view), drag = S.noteDrag;
  const r = renderRoll({ nodes, g, drag, sel: S.sel, playing: S.playing, playBeat: S.playBeat });
  $('#roll').innerHTML = r.svg;
  $('#status').innerHTML = renderStatus(S.song, S.si, view, { anchors: r.anchors, message: statusMessage() });
}

/** Cheap re-render during playback. */
export function renderLive(stepChanged) {
  if (S.view !== 'map') return;
  if (stepChanged) { $('#sectionMap').innerHTML = renderSectionMap(S.song, S.si, S.si, clips()); }
  if (S.mainView === 'patterns') return;
  if (!stepChanged && sec() === S.viewModel?.section && movePlayhead()) return;
  const view = sectionView(S.song, S.si);
  view.homeZ = S.viewModel?.homeZ;
  if (view.section !== S.viewModel?.section) { S.viewModel = view; S.geometry = geometryFor(view); $('#stageHead').innerHTML = renderStageHead(S.song, S.si, view, { keyScope: S.keyScope, modeMenu: S.modeMenu }); syncViewCtl(); }
  S.viewModel = view;
  drawStage();
  drawRoll();
}

/** Between two chords only the playheads move: the drawing stays, and with it whatever is under the pointer. */
function movePlayhead() {
  const marks = document.querySelectorAll('#stage .playhead, #roll .playhead');
  if (S.playBeat == null) return !marks.length;   // another section is playing: nothing moves here
  if (marks.length < 2) return false;
  $('#stage .playhead').innerHTML = stagePlayhead(S.geometry, S.playBeat);
  $('#roll .playhead').innerHTML = rollPlayhead(S.geometry, S.playBeat);
  return true;
}

/** What the stage needs to draw a candidate in place of the selected chord. */
export function previewOf(r) {
  return { z: r.z, tension: r.tension, dramatic: r.dramatic, sus: r.sus, outOfKey: r.analysis.kind !== 'diatonic', tex: r.eff.texLevel ?? 1, name: r.name, roman: r.analysis.label };
}

export function previewChord(chord) {
  const s = sec(), e = effectiveChord(chord, s.key, s.texture);
  const ts = tensionOf(e, s.key), an = analyze(e, s.key);
  return { z: brightnessToZ(brightness(e, s.key), s.key), tension: ts, dramatic: isDramatic(e, s.key, e.q, ts), sus: QUALITIES[e.q].family === 'sus',
    outOfKey: !inKey(e, s.key), tex: e.texLevel ?? 1, name: chordSymbol(e), roman: an.label };
}

/** What the marks on suggestion rows mean: one line of glyphs and single words. */
function glyphKey() {
  const sw = (cls, k) => `<span data-tip="${esc(t('gk.' + k + 'Tip'))}"><i class="gk ${cls}"></i>${esc(t('gk.' + k))}</span>`;
  return `<div class="glyph-key">${sw('fill', 'chord')}${sw('open', 'sus')}${sw('drama', 'drama')}${sw('bar', 'fit')}</div>`;
}

/** The chord the section ends on: where "+ chord" continues from. */
function lastRef(view) {
  const n = view.body[view.body.length - 1];
  return n ? { part: n.part, idx: n.idx } : null;
}

export function renderSide() {
  document.querySelectorAll('.side-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const el = $('#sidePanel');
  const E = (ch, k = sec().key) => chordSymbol(effectiveChord(ch, k, sec().texture));
  const selNode = findNode(S.viewModel, S.sel);
  const replacing = !!(selNode && S.edMode === 'replace');
  if (S.tab === 'suggest') {
    if (replacing) {
      el.innerHTML = renderSuggestPanel(S.ghostList, { mode: 'replace', title: t('edit.replaceWith', { chord: selNode.name }), sub: t('edit.replaceSub'), current: selNode.name, hoverIdx: S.hoverGhost ?? pendingIndex() })
        + renderMorePanel(S.moreList, { open: S.moreOpen, hoverIdx: S.hoverMore, mode: replacing ? 'replace' : 'insert', typed: S.typed || '', typedError: S.typedError })
        + glyphKey();
    } else {
      const c = S.sugCtx;
      const label = c?.prev ? (c.next ? t('sug.between', { prev: E(c.prev), next: E(c.next, c.nextKey) }) : t('sug.after', { chord: E(c.prev) })) : t('sug.start');
      el.innerHTML = renderSuggestPanel(S.ghostList, { mode: 'insert', title: label, sub: c?.prev && c?.next ? t('edit.insertSub') : '', hoverIdx: S.hoverGhost })
        + renderMorePanel(S.moreList, { open: S.moreOpen, hoverIdx: S.hoverMore, mode: replacing ? 'replace' : 'insert', typed: S.typed || '', typedError: S.typedError })
        + glyphKey();
    }
  } else if (S.tab === 'palette') {
    const what = replacing ? t('pal.replace', { chord: selNode.name }) : selNode ? t('pal.insert', { chord: selNode.name }) : t('pal.insertEnd');
    el.innerHTML = `<div class="seg pal-switch"><button class="${S.palView === 'grid' ? 'on' : ''}" data-palview="grid">${esc(t('pal.grid'))}</button><button class="${S.palView === 'circle' ? 'on' : ''}" data-palview="circle">${esc(t('pal.circle'))}</button></div>
      <div class="panel-note pal-what">${esc(what)}</div>`
      + (S.palView === 'grid' ? renderGrid(sec().key, sec().texture, replacing ? 'replace' : 'insert') : renderCircle(sec().key, 300));
  } else {
    // The key the section has now, when it is not that of the section before, is already chosen.
    const at = entryOf(S.song, S.si), s = S.song.sections[at], prev = S.song.sections[at - 1];
    const target = S.modTarget ?? (prev && !keysEqual(prev.key, s.key) ? s.key : null);
    S.modPaths = target && prev ? pathsInto(S.song, at, target, Math.min(4, prof().beatsPerChord || 4)) : null;
    el.innerHTML = renderModPanel(S.song, at, target, S.modPaths, S.modPick);
  }
}

export function renderSamplerView() {
  $('#sampler').innerHTML = renderSampler(S.cvd);
}
