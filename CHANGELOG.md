# Changelog

## Unreleased

- Clearer button names: **Follow host** is now **Play with DAW**, and the piano switch reads **Piano + MIDI** or **MIDI only**.
- With **MIDI only**, a MIDI keyboard on the Bullfinch track plays the other track instead of staying silent.

## 0.2.2

- Playing patterns: what the choice is for and what it plays now share one line.
- **+ chord** keeps the last chord in view next to the suggestions; in a short section it used to scroll away.
- **New song** keeps the key and scale you are in.
- Suggestions follow a chromatic line in the inner voices: after F♯ and A♯m they offer A♯°, because F♯–E♯ goes on to E.
- A chord on the same root is suggested when it gains somewhere to go: Gsus4 → G, F → Fm, C → C7. Shades of the same chord (C → Csus4, C/E) still are not.
- Diminished chords that lead into another chord (E° → F in C) are suggested, resolve where they should, and have a row in the palette.
- A suggestion that answers a secondary dominant or a leading diminished chord says so.
- Pop and ballads know the minor iv (F → Fm → C).
- A suspended dominant stands higher on the stage: it no longer looks almost as calm as the tonic.

## 0.2.1

- Choose how a chord is played right where you select it: **Playing** under the stage lists the patterns that suit the genre.
- A chord selected on the stage stays selected in Playing patterns, and the other way round.
- Playing patterns says clearly whether the choice is for the section or for one chord.
- Your own patterns that suit the genre have places of their own in **Fits**.
- A higher window first shows the whole piano roll, then a larger stage.
- Right click on a section in the song map: duplicate, move or delete it.
- Sections of the example songs are chosen to lead into each other.

## 0.2.0

- Four more scales: Lydian, Mixolydian, Dorian and Phrygian. The menu next to the tonic lists all six from bright to dark, and pointing at one plays the move it is known by. Chords change only where the new scale needs it.
- The same menu lists the scales that share the notes of the section, so that a loop in A minor can become one in D Dorian without changing a chord.
- Suggestions, the palette and modulations follow the scale.
- A MIDI keyboard on the Bullfinch track plays the built-in piano, with the sustain pedal. Its notes are not passed on to other tracks.
- A chord dragged on the stage follows the pointer, and the label names the place where it lands.

## 0.1.1

- A chord can have a playing pattern of its own: choose it above the patterns.
- A chord typed by name stays exactly as written, whatever the texture of the section.
- A new instance stays silent until you change something in it.
- Bar numbers are easier to read.
- Transposing the whole song to another mode works, and the playhead starts at the right chord.
- Lighter on the processor: a silent piano costs almost nothing, and while a chord plays only the playhead is redrawn.
- Song files and projects with damaged or unexpected content can no longer crash the plugin or run code in it.

## 0.1.0

The first release.

- Chord suggestions with reasons, rated against the neighbouring chords, the key, the phrase and the genre.
- A map of the progression: time, brightness and tension.
- Songs made of sections, with prepared changes of key.
- 90 playing patterns: held chords, rhythms, arpeggios and two-handed patterns.
- Plays in time with the DAW; sections and songs can be dragged out as MIDI clips.
- Updates from the More menu, only when you ask for them (macOS).
