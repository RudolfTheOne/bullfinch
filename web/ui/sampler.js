// Palette sampler: every colour role and mark on real stage fragments, drawn by the same renderer
// as the main map from small real sections. Colour pickers change the whole app; codes are secondary.

import { t } from '../i18n/strings.js';
import { colors, COLOR_ROLES, atmosphere } from './colors.js';
import { parseChord } from '../engine/chords.js';
import { makeKey } from '../engine/keys.js';
import { parseNote } from '../engine/pitch.js';
import { makeSection, voiceSong } from '../engine/song.js';
import { suggest } from '../engine/suggest.js';
import { getGenre } from '../engine/genres.js';
import { sectionView } from './view-model.js';
import { renderStage, makeGeometry } from './scene.js';
import { chordSymbol, QUALITIES } from '../engine/chords.js';
import { esc } from './panels.js';

const CM = makeKey(parseNote('C'), 'major');
const ch = (s, beats = 4, tex = null) => ({ ...parseChord(s, { beats }), beats, tex, id: 'x' + Math.random().toString(36).slice(2, 8) });

function songOf(sections) {
  return { format: 'bullfinch-song', version: 1, title: 'sampler', tempo: 96, genre: 'pop.modern', sections };
}
function stage(sections, si = 0, opts = {}) {
  const song = songOf(sections);
  const view = sectionView(song, si, voiceSong(song));
  const g = makeGeometry({ ppb: opts.ppb ?? 34, totalBeats: view.totalBeats, height: opts.height ?? 330, lift: view.lift, extraRight: opts.extraRight ?? 0, minBeats: view.totalBeats, rightPad: view.nextPort ? 170 : 110, lead: view.prevPort ? Math.max(2.4, 70 / (opts.ppb ?? 34)) : 0 });
  let ghosts = null, from = null;
  if (opts.ghosts) {
    const s = song.sections[si];
    const v = voiceSong(song)[si];
    const i = s.chords.length - 1;
    ghosts = suggest({ key: s.key, profile: getGenre(song.genre).profile, sectionTex: s.texture, prev: s.chords[i], prevVoicing: v.body[i] }, { count: 4 })
      .map(r => ({ ...r, name: chordSymbol(r.eff), sus: QUALITIES[r.eff.q].family === 'sus' }));
    from = { part: 'body', idx: i };
  }
  // Never scale a sample above its natural size.
  return renderStage({ view, geometry: g, sel: from, ghosts, ghostFrom: from }).replace('class="stage-svg"', `class="stage-svg" style="max-width:${g.width}px"`);
}

export function renderSampler(cvd) {
  const c = colors();
  const sec = (kind, list, o = {}) => makeSection(kind, CM, list, o);
  // 1. Atmosphere: the same section reaches from the darkest to the brightest corner of C major.
  const grad = stage([sec('verse', [ch('Fm'), ch('Am'), ch('Dm'), ch('Em'), ch('G'), ch('C'), ch('F'), ch('Fmaj7')], { texture: 0 })]);
  // 2. Marks: crimson (B°, G7 tension), open sus crystal, outside-key outline (B♭), common-tone bars.
  const marks = stage([sec('verse', [ch('C'), ch('Csus2'), ch('Bb'), ch('G7'), ch('Bdim'), ch('C')], { texture: 0 })]);
  // 3. Texture as the 4th dimension: the same C chord, simple → warm → ethereal.
  const tex = stage([sec('verse', [ch('C', 4, 0), ch('C', 4, 1), ch('C', 4, 2)], { texture: 0 })], 0, { ppb: 44 });
  // 4. Phrase ends.
  const resolved = stage([sec('verse', [ch('C'), ch('F'), ch('G7'), ch('C')], { texture: 0 })], 0, { ppb: 34, height: 300 });
  const loop = stage([sec('verse', [ch('C'), ch('Am'), ch('F'), ch('G')], { texture: 0, repeats: 2 }), sec('chorus', [ch('F'), ch('C')])], 0, { ppb: 34, height: 300 });
  const question = stage([sec('verse', [ch('C'), ch('Am'), ch('F'), ch('G7')], { texture: 0 }), sec('chorus', [ch('C')])], 0, { ppb: 34, height: 300 });
  const drift = stage([sec('verse', [ch('C'), ch('Am'), ch('Em'), ch('Am')], { texture: 0 }), sec('chorus', [ch('F')])], 0, { ppb: 34, height: 300 });
  // 5. Song chords (solid) vs suggestions (dashed ghosts).
  const solid = stage([sec('verse', [ch('C'), ch('Am'), ch('F'), ch('G7')], { texture: 1 }), sec('chorus', [ch('C')])], 0, { ppb: 30 });
  const ghosts = stage([sec('verse', [ch('C'), ch('Am'), ch('F')], { texture: 1 })], 0, { ppb: 30, ghosts: true, extraRight: 180 });

  const box = (title, svg, cls = '') => `<figure class="smp ${cls}"><figcaption>${esc(title)}</figcaption><div class="smp-stage">${svg}</div></figure>`;
  const stops = Array.from({ length: 11 }, (_, i) => `<span style="background:${atmosphere(i / 10)}"></span>`).join('');
  return `<header class="smp-head">
      <div><h1>${esc(t('sampler.title'))}</h1><p class="hint">${esc(t('sampler.intro'))}</p></div>
      <div class="smp-ctl">
        <label>${esc(t('sampler.cvd'))} <select id="cvdSel">${['none', 'protan', 'deutan', 'tritan', 'achro'].map(k => `<option value="${k}"${cvd === k ? ' selected' : ''}>${esc(t('cvd.' + k))}</option>`).join('')}</select></label>
        <button class="view-tab" data-view="map">← ${esc(t('view.map'))}</button>
      </div></header>
    <div class="smp-body"><div class="smp-main">
      ${box(t('sampler.gradient'), grad)}
      <div class="grad-strip">${stops}<em>${esc(t('stage.dark'))}</em><em>${esc(t('stage.light'))}</em></div>
      ${box(t('sampler.marks'), marks)}
      ${box(t('sampler.textures'), tex)}
      <h3>${esc(t('sampler.states'))}</h3>
      <div class="smp-row grid2">${box('● ' + t('phrase.resolved'), resolved, 'small')}${box('↻ ' + t('phrase.loop'), loop, 'small')}${box('? ' + t('phrase.question'), question, 'small')}${box('… ' + t('phrase.drift'), drift, 'small')}</div>
      <h3>${esc(t('sampler.ghosts'))}</h3>
      <div class="smp-row">${box(t('sampler.solid'), solid, 'half')}${box(t('tab.suggest'), ghosts, 'half')}</div>
    </div>
    <aside class="smp-side"><h3>${esc(t('sampler.colors'))}</h3>
      ${COLOR_ROLES.map(r => `<label class="color-row"><input type="color" data-color="${r}" value="${c[r]}"><span>${esc(t('color.' + r))}</span><code>${c[r]}</code></label>`).join('')}
      <button data-resetcolors="1">${esc(t('sampler.reset'))}</button>
    </aside></div>`;
}
