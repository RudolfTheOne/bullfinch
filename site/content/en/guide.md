# How Bullfinch works

Bullfinch works in one simple loop: **point to hear, click to keep.** You never need to know what a chord is
called: point at it to hear it, and read one line about what it does. This page goes through the window from top
to bottom, and every part of the window also explains itself when you rest the pointer on it.

> You can try most of this in [the browser demo]({{base}}app/): one section, with both built-in sounds.
> Several sections, key changes, your DAW and a MIDI keyboard need the plugin.

## The top bar

- [[+ New song]] starts from an empty section. [[🎲 Example in this genre]] writes a whole song in the style you
  chose, to start from or to learn from; each click writes a different one.
- [[Genre]] and [[Style]] tell Bullfinch what kind of music you are making. The suggestions and the playing
  patterns follow it: 69 styles in 14 genres, from pop and lo-fi to jazz, film and metal.
- [[▶ Loop section]] plays the section you are working on, over and over. [[▶ Song from here]] plays the song from
  this section on. [[Repeat song]] decides what happens after the last section.
- [[Play with DAW]]: press play in your DAW, and Bullfinch plays along, in time with it.
- **The sound**: [[Piano]] is a recorded grand piano, [[Warm keys]] a soft synthesizer that lasts as long as the chord
  does. Both send the notes as MIDI as well. [[MIDI only]] keeps Bullfinch quiet, for when another instrument plays the
  notes. Pointing at a chord still plays it, with the sound you used last. The choice is saved with your project.
- [[🎧 Preview]] turns hearing chords when you point at them on and off.
- **↶ ↷** undo and redo, up to 120 steps across the whole song.

## The song map

A song is made of sections: intro, verse, pre-chorus, chorus, bridge, breakdown and outro. [[Song map]] shows them
all as cards, each with the shape of its chords. Click a card to work on that section.

![The song map: six section cards, each with a clip to drag to a track, and the whole song at the end]({{base}}img/map.png)

- **Drag a card** to change the order. Its small buttons, or a right click, move, duplicate or delete it.
- [[+ Section]] adds a new one.
- [[Drag to track]] puts the section, or at the end the [[whole song]], onto a MIDI track in your DAW as a clip.

Under the map, two tabs switch the view between the section's [[Chord progression]], described next, and its
[Playing patterns](#playing-patterns).

## Above the stage

<img class="half" src="{{base}}img/scales.png" alt="Six scales on A, from bright to dark" loading="lazy">

- **Key and scale.** The scale menu lists six scales from bright to dark, each with a word for its mood and the
  short progression it is known by: point at one to hear it. When you choose another key or scale, only the chords
  that do not fit change.
- Under that list, [[the same notes and chords, another tonic]] offers the scales that share every note with yours:
  A minor can become C major or D Dorian without a single chord changing.
- [[Minor]] is the natural minor scale, also called Aeolian, with one addition from harmonic minor: the raised
  seventh note in the chords that pull home. In A minor that is the G♯ in E, E7 and G♯°7, so these count as chords
  of the key, next to Em and G.
- [[Transpose all sections]] moves the whole song to the new key, not only this section.
- [[Times]] repeats the section in the song.
- [[Snap]] sets the steps in which chords get longer or shorter, and [[Fit]] shows the whole section.
- [[Texture]] decides how rich the chords sound: [[simple]] plays them as written, [[warm]] adds a seventh or a
  ninth where it suits, [[ethereal]] makes them fuller and more open.

## The stage

The stage shows the section you are working on. Each chord is a crystal standing on a floor, with a tile under
it as long as the chord lasts.

![The stage: a verse in A minor, chords as crystals at different heights and depths]({{base}}img/stage.png)

- **Left to right is time**, in bars.
- **Height is tension.** The home chord of the key (the *tonic*, marked ⌂ on the floor) rests on the floor. The
  higher a chord floats, the more it wants to move on.
- **Depth and colour are brightness**, the mood of a chord in this key: dark and blue in front, warm and amber at
  the back. It is measured within the key, so the same chord can be bright in one key and dark in another.
- **A glowing ribbon** joins the chords in order. The small bars ≡ across it count the *common tones*: notes that
  stay from one chord into the next. The more of them, the smoother the change.

A few marks say more about a chord:

- **crimson outline**: strong tension that wants to resolve;
- **open crystal**: a suspended chord, neither major nor minor, waiting to settle;
- **slim crystal**: a diminished chord;
- **dashed outline**: a note outside the key;
- **tag under the crystal**: a bass note other than the root, as in C/G.

At the end of the section a label tells how it ends: [[● Resolved]] on the tonic, [[↻ Loops]] smoothly back to bar 1,
[[→ Leads on]] into the next section, or [[… No pull]] either way. The last chord of the section before and the
first chord of the next one stand dimmed at the edges: click them to hear them, or their names to go there.

## Adding chords

Click [[+ chord]] at the end of the section. A few suggestions appear on the stage as faint crystals where the new
chord would go, each with a word for the way it goes: darker, brighter, more tension, the style's own move.

![After Gadd9: five suggestions for the next chord, standing where it would go]({{base}}img/ghosts.png)

The one marked [[✨ twist]] comes from outside the key: B♭ after C and F, for example. It is there for the moment
when the usual ways on feel too usual. Hypnotic styles go without it, and so do places where a chord such as G7 is
waiting for its answer.

- **Point at a suggestion** to hear it.
- **Click it** to put it in. The suggestions for the chord after it appear at once, so you can keep going.

The panel on the right lists the same suggestions, with more to each:

<img class="half" src="{{base}}img/suggestions.png" alt="The suggestions panel: each chord with a bar, a play button and a reason" loading="lazy">

- **The reason** says in one sentence what the chord does: where it leads, what it borrows, which notes it keeps
  (≡ Holds G, B).
- **The bar** shows how usual the chord is right here, in this style. A long bar is the expected move; a short one is
  a surprise, which may be exactly what you want.
- **▶** plays it in context: the chord before, the suggestion, the chord after.

Each suggestion is rated against the chords before and after it, the key, the place in the four-bar phrase and the
typical progressions of your style. Under the best few, the panel lists every other chord that could go there,
grouped by kind: [[In the key]], [[Suspended (sus)]], [[Borrowed]] from the parallel major or minor, [[Secondary
dominants]] that point at a chord of the key, and [[Chromatic]] ones for a bold colour. You can also type any chord
name, such as `Bb7`, `F#m7b5` or `G/B`; a typed chord stays exactly as written.

The [[Palette]] tab is for when you would rather browse than be told: every chord of the key in a grid, or on the
circle of fifths. The chords of the key are lit in their colours, the home chord has a green outline, and a small
tick shows the tension of each.

<img class="half" src="{{base}}img/circle.png" alt="The circle of fifths in A minor: major chords on the outer ring, minor ones inside, the chords of the key lit" loading="lazy">

## Changing a chord

**Click a chord** on the stage. The chords that could replace it appear right under it, and in the panel on the
right with their reasons. Point at one to hear it and to see it in place; click it to swap.

![Fmaj7 selected: the chords that could replace it, under it on the stage]({{base}}img/pop.png)

The bar under the stage shows what the selected chord is, and what you can do with it:

![The bar under the stage: the selected chord, Replace or Insert after, its length, texture and pattern]({{base}}img/editor.png)

- [[⇄ Replace]] or [[+ Insert after]] switches the suggestions between a chord for this place and a chord after it.
- **Length − +**, or drag the right edge of its tile: from a quarter note to four bars.
- [[Texture]] and [[Playing]] give this one chord a texture or a playing pattern of its own; *as section* follows
  the section.
- [[✕ Delete]], or the Delete key, removes it.
- **Drag a crystal** between two others to move it. Hold Alt (Option on a Mac) to copy it.

## Notes and voice leading

Under the stage, the piano roll shows the notes each chord plays. Bullfinch chooses them so that each chord moves
to the next as little as it can: a note the two chords share is simply held, the others move by small steps. That
is what makes a progression sound smooth rather than blocky. The legend tells held notes, steps and leaps apart,
and a ∥ marks parallel fifths or octaves between the bass and the top voice.

Adding or changing a chord never changes the notes of the chords before it. Once a section is put together, [[Smooth
the voices]] chooses the notes of all its chords again, together. The chords stay the same; some may get another
inversion or octave. Undo brings the old notes back.

**Drag a note** up or down to rearrange its chord. While you hold it, dashed outlines show where it can go: only to
notes that belong to the chord, so it stays the same chord with another sound. You hear it at every step. Moving the
top note is worth trying first, as the ear follows it like a melody. The bass stays where it is.

A chord you arranged turns green. It keeps its notes when you change the chords around it, transpose, or press
[[Smooth the voices]]; only a change of the chord itself, such as another texture, can give it new ones. The ↺ next
to its name lets Bullfinch choose the notes again.

![The piano roll: the notes of a verse, with one chord arranged by hand in green]({{base}}img/roll.png)

## Changing key between sections

A section can come in in another key, for example a last chorus that lifts. Press [[↗ Change key]] next to the key of
the section. The same window opens from the key under a neighbouring section on the stage, and from the small button
between two cards of the song map. It asks one thing, how the section should come in:

- [[Same key]] as the section before;
- [[Lift]]: a whole tone up;
- [[Brighten]] (from minor to major) or [[Darken]] (from major to minor), on the same tonic;
- [[Surprise]]: a far key, as in films.

One click changes the key and plays the change; click another to compare. With [[Smooth way in]] on, Bullfinch puts
chords that lead into the new key at the end of the section before, in place of its last ones, and shows which. Off,
the new key simply starts. [[Done]], or a click elsewhere, keeps it, as one step of undo; **Esc** puts everything back.

If you choose another key by hand, the button says how it is entered (*from A minor: straight in*): open it and tick
[[Smooth way in]].

<img class="half" src="{{base}}img/transition.png" alt="How should Chorus come in? Same key, lift, brighten or surprise, with a smooth way in" loading="lazy">

[[More…]] opens every key in the side panel, from the closely related ones to the far away (the small bars count the
notes that change), and seven ways to get there. [[▶ Listen]] plays one, [[Apply]] uses it:

- [[Direct shift]]: the new section simply starts in the new key (one step up is the classic last-chorus lift);
- [[Pivot chord]]: a chord that belongs to both keys;
- [[Common tone]]: a note that stays while the harmony turns;
- [[Mode mixture]]: a chord borrowed from the parallel key, a darker door;
- [[Chromatic mediant]]: a cinematic jump of a third over a shared note;
- [[Dominant]]: the new key's V, pointing straight at its home chord;
- [[ii–V]]: the smoothest prepared arrival.

If the section before repeats, its last time through is split off, so the change is played only once, on the way
out.

## Playing patterns

Switch from [[Chord progression]] to [[Playing patterns]] to choose how the chords are played.

![Arpeggios from steady to busy, each with a drawing of its notes]({{base}}img/patterns.png)

On the left, **what kind of playing**:

- [[Fits]] your style: the patterns made for it, a good place to start;
- ★ [[Favourites]]: the ones you starred;
- [[Held chords]], [[Chord rhythms]], [[Arpeggios]], and [[Bass and chords]] for two hands.

On the right, **how busy**: from calm to busy, each pattern with a small drawing of its notes. Point at one to hear
it on your own chords, click to use it. A pattern plays your chords as they are voiced, so the changes stay smooth.

- [[Choose for]] gives the pattern to the whole section or to one chord; [[Use in every section]] to the whole song.
- [[Swing]] follows the style (*auto*), or set it to *none*, *light* or *full*.

## Playing with a MIDI keyboard

Put a MIDI keyboard on the Bullfinch track and play: the keys open at the bottom of the window. [[🎹 MIDI]] at the
bottom right opens and closes them.

![The keys: the left hand's keys name chords, the right hand's keys name how it sounds]({{base}}img/keys.png)

In [[Chord assistant]] mode the keyboard is split at middle C:

- **The left hand chooses the chord.** Each key below the split plays the chord on its note, as the section's key
  and texture make it.
- **The right hand chooses how it sounds.** The seven white keys from the split up are [[Base]], [[Simple]],
  [[Rich]], [[Sus]], [[Darker / Brighter]], [[Tension]] and [[Bass]]: one change at a time, always from the plain
  chord.
- **Right hand alone** changes the selected chord, or, while the song plays, the chord that is playing.
- [[🔒 Stay in key]] (on by default) makes every key play something that fits. Turn it off, and the black keys play
  borrowed chords, the ♭II, half-diminished and leading diminished chords for more colour.

The last chord you play becomes the first suggestion, marked 🎹, so you can put it into the song with one click.
With a chord selected, the chord you play stands in its place on the stage: **Enter** or a click on it keeps it,
**Esc** or a click elsewhere leaves the old one.

[[Split]] moves the split point: click it, then press a key. [[Plain keyboard]] turns the assistant off, to play a
melody over the chords; [[Stay in key]] keeps that melody in the scale too.

## Shortcuts

- **Space**: play or stop (in a DAW, the DAW's own transport)
- **← →**: the chord before or after the selected one
- **Delete / Backspace**: remove the selected chord
- **Alt / Option + drag**: copy a chord
- **Enter**: keep the chord played on the MIDI keyboard
- **Esc**: leave the chord played on the MIDI keyboard, or close the suggestions
- **Cmd+Z / Ctrl+Z**, **Shift+Cmd+Z / Ctrl+Shift+Z**: undo, redo

## Under the hood

For the curious. Bullfinch uses no generative AI and no cloud: its suggestions come from published models of how
listeners hear harmony, computed on your computer, so the same situation always gives the same list.

- **Distance and pull between chords**: Lerdahl, *Tonal Pitch Space* (2001), and the attraction model of Lerdahl &
  Krumhansl (2007).
- **Roughness**: Sethares' dissonance curve (1993), over the partials of the notes.
- **Tonal stability**: the Krumhansl–Kessler key profiles, measured for major and minor and adapted to the four other scales.
- **Brightness**: checked against listener ratings from Lahdelma & Eerola (2016).
- **Voice leading**: the notes are chosen together (dynamic programming), from the chord you change to the end of the
  section, keeping common tones, a smooth top line and a clear low end. The chords before it keep the notes they have.

All the music theory is readable JavaScript in
[web/engine](https://github.com/RudolfTheOne/bullfinch/tree/main/web/engine); the plugin around it (JUCE, C++) keeps
time with your DAW, handles MIDI and plays the built-in sounds.

The piano is made from the [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano), a Yamaha
C5 recorded by Alexander Holm, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The recordings
were changed for Bullfinch: two layers chosen, shortened, matched in loudness and compressed. The warm keys are
Bullfinch's own.
