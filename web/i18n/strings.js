// All interface texts. Params in {braces}; {n|one|other} picks the plural form.
//
// Glossary: one word per idea, the same in every panel. Use only these on screen.
//   suggestions           chords the app proposes, on the stage and in the panel
//   replace               swap the selected chord for another
//   insert                add a chord after the selected one, or at the end
//   common tone ≡         a note that stays into the next chord
//   tonic                 the key's home chord
//   brightness            dark (front) to bright (back) on the stage
//   tension               height on the stage
//   fit                   the score bar of a suggestion

const STRINGS = {
  'app.name': 'Bullfinch',
  'app.tagline': 'chord progressions',
  'view.map': 'Map',
  'view.sampler': 'Palette sampler',

  'key.major': 'major', 'key.minor': 'minor',
  'key.section': 'Section key',
  'key.transposeSong': 'Transpose all sections',
  'key.transposeTip': 'When on, choosing a key transposes every section by the same interval (modulations are kept). When off, only this section changes key.',
  'key.change': 'Change key',
  'genre.label': 'Genre', 'genre.style': 'Style',

  'tempo.bpm': 'BPM',

  'transport.loop': '▶ Loop section',
  'transport.song': '▶ Song from here',
  'transport.stop': '■ Stop',
  'transport.playingSection': 'Looping {name}',
  'transport.playingSong': 'Playing the song',

  'hover.on': '🎧 Preview: on', 'hover.off': '🎧 Preview: off',
  'hover.tip': 'When the pointer rests on a suggestion or a palette chord, you hear that one chord. ▶ on a card plays it between its neighbours.',
  'follow.on': '🔗 Follow host: on', 'follow.off': '🔗 Follow host: off',
  'follow.tip': 'When on, Bullfinch plays in time with the transport of your DAW: the highlighted choice, the section on the stage in a loop or the whole song. Both start from bar 1 of the project.',
  'repeat.on': '↻ Repeat song: on', 'repeat.off': '↻ Repeat song: off',
  'repeat.tip': 'What happens after the last section: on = the song starts again, off = silence. A looped section always repeats.',
  'mainview.chords': 'Chords', 'mainview.patterns': 'Playing patterns',
  'pat.askKind': 'What kind of playing?', 'pat.askBusy': 'How busy?', 'pat.how': 'Point to hear it on your chords, click to use it.',
  'pat.fits': 'Fits {genre}', 'pat.kindWhat.fit': 'A good place to start',
  'pat.kind.held': 'Held chords', 'pat.kindWhat.held': 'Long notes that ring',
  'pat.kind.pulse': 'Chord rhythms', 'pat.kindWhat.pulse': 'The whole chord, repeated',
  'pat.kind.arp': 'Arpeggios', 'pat.kindWhat.arp': 'One note after another',
  'pat.kind.hands': 'Bass and chords', 'pat.kindWhat.hands': 'Two hands, like a pianist',
  'pat.busy.0': 'Calm', 'pat.hits.0': '1–2 hits a bar', 'pat.busy.1': 'Steady', 'pat.hits.1': '3–4 hits a bar',
  'pat.busy.2': 'Lively', 'pat.hits.2': '5–8 hits a bar', 'pat.busy.3': 'Busy', 'pat.hits.3': '9–16 hits a bar',
  'pat.none': 'None in this group.', 'pat.now': '{section} is played as', 'pat.inUse': 'in use',
  'pat.useAll': 'Use in every section', 'pat.usedAll': '{name} is now used in every section',
  'pat.swing': 'Swing', 'pat.swing.0': 'none', 'pat.swing.1': 'light', 'pat.swing.2': 'full', 'pat.swingTip': 'Moves the notes between the beats later, as in jazz, shuffle and lo-fi.',
  'file.lastSong': 'This is the song you worked on last. “+ New song” starts an empty one.',
  'piano.on': '🎹 Piano: on', 'piano.off': '🎹 Piano: off',
  'piano.tip': 'The built-in piano on this track. Turn it off when another track plays the chords through MIDI From. Previews of single chords still use it.',
  'midi.drag': 'Drag to track', 'midi.song': 'Whole song',
  'midi.tip': 'MIDI clip: press, hold and drag it onto a MIDI track in your DAW.',
  'midi.how': 'Press and hold the clip, then drag it onto a MIDI track in your DAW.',
  'follow.ended': 'The song has ended. It starts at bar 1 of the project.',
  'undo': 'Undo', 'redo': 'Redo',
  'file.save': 'Save state', 'file.load': 'Load state', 'file.new': '+ New song', 'file.demo': '🎲 Example in this genre',
  'file.newMsg': 'New empty song. Ctrl+Z brings the previous one back.', 'file.demoMsg': 'Example in {genre}. Each click writes a different one; Ctrl+Z brings the previous song back.',
  'menu.more': 'More', 'menu.theme': 'Theme', 'menu.cvd': 'Colour-vision simulation',
  'file.saved': 'State saved as {file}', 'file.loaded': 'State loaded', 'file.error': 'Could not read the file: {msg}',

  'sec.intro': 'Intro', 'sec.verse': 'Verse', 'sec.prechorus': 'Pre-chorus', 'sec.chorus': 'Chorus',
  'sec.bridge': 'Bridge', 'sec.breakdown': 'Breakdown', 'sec.outro': 'Outro',
  'sec.map': 'Song map', 'sec.mapHint': 'Drag cards to set the order. Each section is a loop of its own.',
  'sec.add': '+ Section', 'sec.duplicate': 'Duplicate', 'sec.delete': 'Delete section',
  'sec.moveLeft': 'Move left', 'sec.moveRight': 'Move right',
  'sec.repeats': 'Times',
  'sec.bars': '{n|bar|bars}', 'sec.empty': 'empty',
  'sec.texture': 'Texture',
  'sec.arrival': 'enters via {path}',
  'sec.lift': 'raised by {n}',

  'tex.0': 'simple', 'tex.1': 'warm', 'tex.2': 'ethereal', 'tex.inherit': 'as section',
  'tex.tip': 'Texture changes the chord: simple = as written, warm = diatonic 7th or add9, ethereal = 9ths and open spread',

  'stage.dark': 'dark', 'stage.light': 'light', 'stage.tension': 'tension',
  'stage.home': 'tonic',
  'stage.portPrev': '← {name} · {chord}', 'stage.portNext': '{name} · {chord} →', 'stage.portLoop': '↻ back to bar 1', 'stage.portPrevSec': '← {name}', 'stage.portNextSec': '{name} →', 'stage.portPlayNext': 'First chord of {name} ({chord}). Click to hear it; the name below takes you there.', 'stage.exitTo': '{state} → {name}', 'stage.exitEnd': '{state} · end of song', 'stage.portPlay': 'Last chord of the {name}: {chord}. Click to hear it.', 'stage.anchorTip': '{n} common tone(s), one bar each: they sound on into the next chord, so the change is smooth. The more, the smoother.', 'legend.height': '<b>dashed line to the floor</b> = tension (higher = more tension)', 'legend.colour': '<b>colour and depth</b> = brightness (dark in front, light at the back)', 'legend.drama': '<b>crimson outline</b> = dramatic tension that wants to resolve', 'legend.home': '<b>⌂</b> = tonic (the key\'s home chord)', 'sec.dragTip': 'Drag to move the section', 'sug.typePh': 'Type any chord, e.g. Bb7 or F#m7b5', 'sug.typeErr': 'Not a chord name I know. Try e.g. C, Am7, Bb7, F#m7b5, Dsus4, G/B.', 'sug.kindWhy.diatonic': 'built from the notes of the key', 'sug.kindWhy.colour': 'no third: open, waiting to settle', 'sug.kindWhy.borrowed': 'from the parallel major/minor: a change of light', 'sug.kindWhy.secondary': 'a dominant that pulls to a chord of the key', 'sug.kindWhy.chromatic': 'outside the key: a bold colour', 'sug.kind.diatonic': 'In the key', 'sug.kind.colour': 'Suspended (sus)', 'sug.kind.borrowed': 'Borrowed', 'sug.kind.secondary': 'Secondary dominants', 'sug.kind.chromatic': 'Chromatic',
  'stage.empty': 'Empty section. Pick a first chord from the suggestions or the palette.',
  'stage.oldLayer': '{key} · tonic layer', 'stage.lifted': '{key} · raised by {n} changed notes',
  'stage.zoom': 'Zoom', 'stage.snap': 'Snap', 'stage.snap.1': '1/4', 'stage.snap.2': '1/2', 'stage.snap.4': '1 bar',

  'stage.append': '+ chord', 'stage.slotPick': 'next chord: pick one of these', 'move.to': '{chord} → position {n}', 'move.copy': 'Copy {chord} → position {n}', 'move.moved': 'Moved {chord} to position {n}', 'move.copied': 'Copied {chord}', 'legendS.anchorClamp': '<b class="clamp-glyph">≡</b> common tones', 'legend.anchorClamp': 'Small bars across the ribbon = notes held into the next chord, one bar per note (the same bars mark them in the piano roll and the suggestion list)', 'legendS.bass': '<b class="bass-chip">G</b> bass', 'legend.bass': 'A tag under the crystal = the chord stands on another bass note (inversion or passing bass, e.g. C/G)', 'legendS.dim': '<b>⬨</b> diminished', 'legend.dim': 'A slim, sharp crystal = a diminished chord', 'legendS.height': '<b>┆</b> tension', 'legendS.colour': '<b>front → back</b> darker → brighter', 'legendS.drama': '<b style="color:var(--c-crimson)">◇</b> dramatic', 'legendS.home': '<b>⌂</b> tonic', 'legendS.drag': '<b>⇆</b> drag to move', 'legend.drag': 'Drag a chord to move it (Alt/Option: copy). Drag the right edge of its tile to change its length.', 'pk.out': 'outside the key', 'pk.outTip': 'Dashed outline = a chord with a note outside the key', 'pk.bar': 'tension', 'pk.barTip': 'Bar along the bottom = tension (longer = more)', 'gk.chord': 'chord', 'gk.sus': 'sus', 'gk.drama': 'dramatic', 'gk.fit': 'fit', 'gk.chordTip': 'Colour = brightness in this key (dark blue → amber)', 'gk.susTip': 'Open outline = suspended chord (no third)', 'gk.dramaTip': 'Crimson ring = dramatic tension that wants to resolve', 'gk.fitTip': 'Bar = how well it fits here. A short bar means less usual here, not wrong.', 'pop.title': 'Replace {chord} with', 'pop.hint': 'point to hear it · click to replace', 'stage.appendTip': 'Add a chord at the end of the section',

  'phrase.resolved': 'Resolved', 'phrase.loop': 'Loops', 'phrase.question': 'Leads on', 'phrase.drift': 'No pull',
  'phrase.why.resolved': 'Lands on the tonic after moving away — a complete phrase.',
  'phrase.why.loop': 'The last chord pulls back to the first one — a seamless loop.',
  'phrase.why.questionLead': 'The last chord pulls into the next section — the phrase hands over.',
  'phrase.why.questionHigh': 'Ends high, still in the air — it asks for what follows.',
  'phrase.why.drift': 'The last chord pulls neither to the tonic nor back to the start — the phrase just stops.',
  'phrase.empty': 'No chords yet.',
  'phrase.toNext': 'into {name}', 'phrase.toRepeat': 'back to the start', 'phrase.toEnd': 'end of song (loops)',

  'edit.bar': 'bar {bar}, beat {beat}',
  'edit.length': 'Length', 'edit.beats': '{n|beat|beats}', 'edit.barsLen': '{n|bar|bars}', 'edit.texture': 'Texture',
  'edit.insert': '+ Insert after', 'edit.delete': '✕ Delete', 'edit.replaceWith': 'Replace {chord} with…', 'edit.change': '⇄ Replace',
  'edit.replaceSub': 'Rated against the chords before and after it.', 'edit.insertSub': 'Rated against the chord before and after the new place.',

  'edit.outOfKey': 'outside the key', 'edit.borrowed': 'borrowed', 'edit.secondary': 'secondary dominant',
  'edit.bridge': 'modulation bridge',
  'edit.tension': 'tension {v}', 'edit.tensionW': 'tension: {w}', 'edit.brightW': 'brightness: {w}', 'lvlB.low': 'low', 'lvlB.mid': 'medium', 'lvlB.high': 'high', 'edit.brightTip': 'relative to the key: 0 = its darkest chord, 100 = its brightest', 'lvl.low': 'low', 'lvl.mid': 'medium', 'lvl.high': 'high', 'edit.brightness': 'brightness {v}',
  'edit.notes': 'Notes',

  'tab.suggest': 'Suggestions', 'tab.palette': 'Palette', 'tab.modulate': 'Modulate',
  'sug.after': 'After {chord}', 'sug.between': 'Between {prev} and {next}', 'sug.start': 'First chord',
  'sug.insert': 'Insert', 'sug.replace': 'Replace',
  'sug.play': 'Play in context: chord before → this → chord after',
  'pal.grid': 'Grid', 'pal.circle': 'Circle of fifths', 'pal.insert': 'Click = insert after {chord}', 'pal.insertEnd': 'Click = add at the end of the section',
  'pal.replace': 'Click = put it in place of {chord}',
  'pal.row.diatonic': 'In key', 'pal.row.seventh': 'Sevenths', 'pal.row.colour': 'Sus / add9',
  'pal.row.borrowed': 'Borrowed', 'pal.row.secondary': 'Secondary dominants',
  'pal.circleTip': 'Outer ring = major chord on that root, inner ring = minor. The same click always gives the same chord.',

  'mod.title': 'Modulate into {section}', 'mod.from': 'from {key} ({prev})', 'mod.first': 'This is the first section: only a key change is possible.',
  'mod.pickKey': '1. Choose the target key', 'mod.liftKey': '= one scale note different from {key}', 'mod.grp.related': 'Closely related', 'mod.grp.parallel': 'Parallel', 'mod.grp.rest': 'Further away', 'mod.pickPath': '2. Choose a path · hover to hear the seam',
  'mod.lift': '{n} changed notes', 'mod.apply': 'Apply', 'mod.remove': 'Remove modulation', 'mod.preview': '▶ Seam',
  'mod.unavailable': 'not available',
  'mod.rel.relative': 'relative', 'mod.rel.parallel': 'parallel', 'mod.rel.dominant': 'dominant', 'mod.rel.subdominant': 'subdominant',
  'mod.rel.stepUp': 'step up', 'mod.rel.halfStepUp': 'half step up', 'mod.rel.mediant': 'mediant', 'mod.rel.distant': 'distant',
  'mod.path.direct': 'Direct shift', 'mod.path.pivot': 'Pivot chord', 'mod.path.commonTone': 'Common tone',
  'mod.path.mixture': 'Mode mixture', 'mod.path.mediant': 'Chromatic mediant', 'mod.path.dominant': 'Dominant', 'mod.path.iiV': 'ii–V',
  'mod.why.direct': 'No preparation: the new section simply starts in {to}. Bold, can sound abrupt.',
  'mod.why.truckDriver': 'The classic last-chorus lift: up a whole step into {to}, no preparation.',
  'mod.why.dominant': '{v} is the dominant of {to}: it points straight at the new tonic.',
  'mod.why.iiV': '{ii} → {v}: a prepared arrival in {to}, the smoothest standard route.',
  'mod.why.pivot': '{chord} belongs to both keys — {inA} in {from}, {inB} in {to} — so the ear is re-read, not jolted.',
  'mod.why.commonTone': '{chord} keeps the melody note {note} while the harmony turns toward {to}.',
  'mod.why.commonToneInner': '{chord} keeps {note} from the last chord and turns toward {to}.',
  'mod.why.mixture': '{chord} is borrowed from {par} and is {inB} in {to}: a darker door into the new key.',
  'mod.why.mediantVia': 'A third-jump to {chord} over a shared note, then home in {to} — cinematic.',
  'mod.why.mediantJump': 'A jump of a third straight into {to}, held together by a shared note.',
  'mod.none.pivot': 'No chord belongs to both keys. Try a closer key first.',
  'mod.none.mixture': 'No borrowed chord of the old key belongs to {to}.',
  'mod.none.mediant': 'Only for keys a third apart (C → E, A♭, A, E♭).',
  'mod.none.commonTone': 'The last chord shares no note with a chord of {to}.',
  'mod.applied': 'Modulated into {to} via {path}',

  'reason.resolves': '{chord} answers the tension of {prev} — it lands on the tonic.',
  'reason.deceptive': 'Deceptive turn: the ear expects {home}, {chord} lands softer and sadder.',
  'reason.secondary': '{chord} is a secondary dominant: it points strongly at {target}.',
  'reason.borrowedFromMajor': '{chord} comes from {tonic} major: a brighter colour that lifts the mood.', 'reason.borrowedFromMinor': '{chord} comes from {tonic} minor: a darker, filmic shade.', 'reason.chromatic': '{chord} is outside the key: a bold colour.',
  'reason.leadsInto': '{chord} leads naturally into {next}.',
  'reason.suspended': '{chord} hangs in the air — neither major nor minor, it wants to settle.',
  'reason.home': '{chord} is the tonic: the phrase can rest here.',
  'reason.start': 'Start on the tonic: {chord} sets the key.',
  'reason.buildsTension': '{chord} builds tension that pulls back to {home}.',
  'reason.towardLight': '{chord} turns toward the light.',
  'reason.towardShadow': '{chord} turns toward the shadow.',
  'reason.predominant': '{chord} moves away from the tonic and prepares the dominant.',
  'reason.gentle': '{chord} is a gentle move that keeps the mood.',
  'reason.bassLine': '{chord}: the bass steps to {bass} — a walking line that carries the change.',
  'roll.anchorTip': 'Common tone: the same note sounds on into the next chord.',
  'reason.halfCadence': '{chord} ends the 4-bar phrase on tension: a half cadence that asks for more.',
  'reason.idiom': '{chord} continues {idiom} ({seq}), a typical move in this genre.',
  'tag.idiom': 'genre move',
  'reason.passingDim': '{chord} is a passing diminished chord: the bass climbs a semitone into {target}.',
  'reason.tritoneSub': '{chord} stands in for the dominant (tritone substitute): the bass slides a semitone down to {home}.',
  'reason.keeps': '{glyph} Holds {notes}.',
  'tag.resolution': 'resolution', 'tag.deceptive': 'deceptive', 'tag.secondary': 'secondary', 'tag.borrowed': 'borrowed',
  'tag.leads': 'leads on', 'tag.suspended': 'suspended', 'tag.home': 'tonic', 'tag.tension': 'tension',
  'tag.light': 'brighter', 'tag.shadow': 'darker', 'tag.away': 'away', 'tag.gentle': 'gentle', 'tag.bass': 'bass line',

  'roll.title': 'Notes and voice leading', 'roll.bass': 'BASS', 'roll.upper': 'UPPER',
  'roll.legend.anchor': 'common tone', 'roll.legend.step': 'step', 'roll.legend.leap': 'leap',
  'roll.empty': 'Notes appear here once the section has chords.', 'roll.parallel': 'parallel fifths/octaves in the outer voices',

  'status.key': 'Key {key}', 'status.length': '{bars|bar|bars}',

  'sampler.title': 'Palette sampler', 'sampler.intro': 'Every colour and mark on a real stage. Change a colour on the right and the whole app follows. Codes are shown only for reference.',
  'sampler.gradient': 'Atmosphere gradient: dark (front) → light (back)',
  'sampler.marks': 'Marks: crimson tension, open sus crystal, outside-key outline, common tones ≡',
  'sampler.textures': 'Texture: simple · warm · ethereal',
  'sampler.states': 'Phrase-end states',
  'sampler.ghosts': 'Song chords vs. suggestions', 'sampler.solid': 'In the song',
  'sampler.cvd': 'Colour-vision simulation', 'cvd.none': 'Typical vision', 'cvd.protan': 'Protanopia', 'cvd.deutan': 'Deuteranopia',
  'cvd.tritan': 'Tritanopia', 'cvd.achro': 'Achromatopsia',
  'sampler.colors': 'Colours', 'sampler.reset': 'Reset colours',
  'color.indigo': 'Dark / melancholy', 'color.turquoise': 'Middle', 'color.amber': 'Light / euphoria', 'color.crimson': 'Dramatic tension',
  'color.resolved': '● Resolved', 'color.loop': '↻ Loops', 'color.question': '→ Leads on', 'color.drift': '… No pull', 'color.anchor': 'Common tone ≡',
};

export function t(key, params = {}) {
  return (STRINGS[key] ?? key)
    .replace(/\{(\w+)\|([^|}]*)\|([^|}]*)\}/g, (_, k, one, other) => `${params[k]} ${Number(params[k]) === 1 ? one : other}`)
    .replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '');
}
