// Section names as shown on screen. Two sections of the same kind are numbered ("Verse 1", "Verse 2")
// unless they were named by hand; a single one keeps the plain name.

import { t } from '../i18n/strings.js';

export function sectionName(song, si) {
  const s = song.sections[si];
  if (!s) return '';
  if (s.name) return s.name;
  const base = t('sec.' + s.kind);
  const same = song.sections.filter(x => x.kind === s.kind && !x.name);
  if (same.length < 2) return base;
  return base + ' ' + (same.indexOf(s) + 1);
}
