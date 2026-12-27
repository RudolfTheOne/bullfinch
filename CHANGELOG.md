# Changelog

## Unreleased

- On Windows the lists (the tonic of a section, genre, style, sound and the others) stay open, so you can choose from
  them. They used to close again at once.

## 0.6.1

Fixes in how Bullfinch thinks about harmony. Songs you have saved stay as they are.

- Taking back or changing how a section comes in no longer deletes chords of your own when you had moved, copied or
  added chords around the ones that lead there.
- Changing between major and minor leaves every chord that fits both, such as Csus4 or G7sus4, and G/B keeps its B in the
  bass, where it used to clash.
- In minor keys the suggestions know where more chords lead: in A minor B7 and D♯°7 lead to E, not Em, and A7 leads to
  Dm. Their numerals say so too: B7 is V7/V, A7 is V7/iv.
- The Roman numeral of a suggestion is the same once the chord is on the stage, in every key: Dadd9/F♯ in C is V⁶/V.
- Changing key between sharps and flats, as from F♯ to D♭, offers the same ways in as from C to G. **Brighten** and
  **Darken** choose the simpler name of a key: C♯ minor, not D♭ minor.
- The reasons name chords in the spelling of your key, D♯m and not E♭m.
- Making a chord longer no longer takes a section past 16 bars, and a key change at a very short ending no longer makes
  the section longer.

## 0.6.0

- A new **Piano**: a recorded grand piano, a Yamaha C5, takes the place of the synthesised one.
- A second sound, **Warm keys**: a soft synthesizer that lasts as long as a chord does. Choose it where **Piano + MIDI**
  used to be; both sounds still send MIDI, and **MIDI only** is there too. The choice is saved with the project. Older
  projects open with the piano, or stay silent if they were on MIDI only.
- The browser demo has both sounds and lets you choose.
- The plugin is about 7 MB larger, for the recordings.
- The Roman numeral of a suggested chord matches its name: E7 in A minor is V7 and B♭maj7 is ♭IImaj7, as on the stage.
  The suggestions used to show the numeral of the plain chord, V and ♭II.
- The guide says what the Minor scale is: natural minor, with the raised seventh of harmonic minor in the chords that
  pull home.

## 0.5.0

- A **✨ twist** at the end of the suggestions: one chord from outside the key (B♭ after C and F, for example), when
  none is among them. Cautious styles such as Modern pop hardly ever showed one. Not in hypnotic styles, nor after a
  chord that asks for its resolution, such as G7.
- Rearrange a chord by hand: drag one of its upper notes up or down in the piano roll. It goes only where it fits the
  chord, so the chord keeps its name, and you hear the chord at every step.
- A chord you arranged is green in the piano roll and keeps its notes when you change the chords around it, press
  **Smooth the voices**, choose another style or transpose. **↺** by its name lets Bullfinch choose the notes again.
- The message after **Smooth the voices** no longer says the number of chords twice.

## 0.4.0

- Changing key between sections is one question now: how should the section come in? **Same key**, **Lift**,
  **Brighten** or **Darken**, or **Surprise**. One click sets it, puts in chords that lead there and plays it. It opens
  from **↗ Change key** by the section's key, from the stage and from between two cards of the song map; **More…** has
  every key and the seven ways. The Modulate tab is gone.
- Removing a modulation gives a section back exactly the key and chords it had; it used to get the key of the section
  before. The way out of a section follows when its own key changes.
- Adding or changing a chord no longer changes the notes of the chords before it. They keep the notes they have, also
  in the saved song; the chords from the changed one to the end of the section are voiced together.
- **Smooth the voices**, above the piano roll, chooses the notes of the whole section again, together. Useful once a
  section has been put together chord by chord; the chords stay the same.
- Playing along with the DAW, the playhead runs smoothly also while a chord is selected or suggestions are open. It
  used to jump from chord to chord then, for example after deleting a chord.
- The **ethereal** texture voices its chords more cleanly: no cluster of three close notes in the middle, no second
  between the two top notes, and no minor ninth just above the bass. Simple and warm sound as before.
- **▶ Loop section** and **▶ Song from here** keep their width when they turn into **■ Stop**, so the buttons next
  to them no longer jump.
- In a section that loops back to its start, **↻ back to bar 1** runs below the bar numbers instead of across them.
- Ready for translations: every word on screen comes from one file per language, and the names of styles,
  patterns and themes can be translated too. A language menu appears under **More** once there is a second
  language. Numbers take the right form in languages with more than two (1 takt, 2 takty, 5 taktów).
- **More → ☕ Buy the author a coffee** opens the place on the website where you can.

## 0.3.3

- With a chord selected, a chord played on the MIDI keyboard stands in its place on the stage, so you see and hear it
  in context. **Enter** or a click on it keeps it; **Esc** or a click elsewhere leaves the selected chord as it was.
  While it waits, the right hand alone changes it (Rich, Darker…), not the selected chord. With suggestions for the
  next chord open, **Enter** puts in the 🎹 one.
- Pointing at the chord before the suggestions now really plays it. The sound was cancelled when the pointer moved
  from one face of the crystal to another.
- A chord you point at and then click sounds once, not twice. A chord heard less than 1.5 s ago is not struck again.
- The stage's axis words explain themselves: point at **tension ▲** or at **dark ↙** / **light ↗**. The legend under
  the stage keeps only the marks the axes do not explain, and common tones are explained once, by the piano roll's
  legend.
- A tooltip on a plain explanation stays when you click it.

## 0.3.2

- Point at a chord of the song to hear it also while suggestions for the next one are open, as they are after every
  chord played on a MIDI keyboard.
- The first chord of a song: its suggestions stand in the first bar on their own, under “first chord: pick one of
  these”, instead of on paths that seemed to lead out of nothing.
- A chord played on a MIDI keyboard sounds exactly as it will in the song once you put it in: the same notes in the
  same octaves, led from the chord before. It used to stand alone, with its top note often an octave lower than in
  the song, so it sounded fuller on the keyboard than in playback.

## 0.3.1

- A chord no longer sounds by itself when something in the window changes under a resting pointer, such as the
  update notes giving way to “installed”. A preview needs the pointer to move.
- The keys of the MIDI keyboard say which hand does what, with a gap between the hands; the keys above the seven of
  the right hand, which repeat them, are fainter.
- The 🎹 mark on a crystal shows the chord the right hand is changing while it does, instead of the one it would change.

## 0.3.0

- Clearer button names: **Follow host** is now **Play with DAW**, and the piano switch reads **Piano + MIDI** or **MIDI only**.
- With **MIDI only**, a MIDI keyboard on the Bullfinch track plays the other track instead of staying silent.
- A MIDI keyboard can play chords for you. Below middle C a key plays the chord on its note, in the key and texture of
  the section. The seven white keys from middle C up change how it sounds: Base, Simple, Rich, Sus, Darker/Brighter,
  Tension, Bass. The right hand alone changes the selected chord or, while the song plays, the chord in the loop,
  which is silent until its next chord. It works with the window closed too.
- **🎹 MIDI** in the status row shows the keys and what each one plays, and opens by itself when you play a key.
  **Stay in key** is next to it and on by default: the black keys play the chord below them, or on a plain keyboard the
  note below. Switch it off for borrowed and passing chords on all twelve keys. **Plain keyboard** plays the notes as
  they are, and the split point can be any key.
- The last chord you play on the keyboard is the first suggestion, rated and explained like the others and marked 🎹:
  in place of the selected chord, or else after the end of the section. Nothing goes into the song until you click it.
- While a keyboard is in use, a small keyboard mark shows which crystal on the stage the right hand changes.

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
