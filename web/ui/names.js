// Section names as shown on screen. Two sections of the same kind are numbered ("Verse 1", "Verse 2")
// unless they were named by hand; a single one keeps the plain name.

import { t, tName } from '../i18n/strings.js';

export function sectionName(song, si) {
  const s = song.sections[si];
  if (!s) return '';
  if (s.name) return s.name;
  const base = t('sec.' + s.kind);
  const same = song.sections.filter(x => x.kind === s.kind && !x.name);
  if (same.length < 2) return base;
  return base + ' ' + (same.indexOf(s) + 1);
}

// Names that come from the data: a translation where the language has one, otherwise the name as written.
export const familyName = f => tName('family.' + f.id, f.name);
export const genreName = g => tName('style.' + g.id, g.name);
export const patternName = p => p && tName('pattern.' + p.id, p.name);
export const groupName = g => tName('patternGroup.' + g.id, g.name);
export const themeName = (id, theme) => tName('theme.' + id, theme.name);
