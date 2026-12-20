// Genre taxonomy: 14 families, 69 subgenres. Pure data and two lookup helpers.
//
// A genre only biases suggestions: default tempo, harmonic rhythm (beatsPerChord), mode, texture,
// register and multipliers on chord qualities, scale degrees and root motion. Profiles hold only
// overrides; getGenre() deep-merges DEFAULT_PROFILE <- family <- subgenre.

export const DEFAULT_GENRE_ID = 'pop.modern';

export const DEFAULT_PROFILE = {
  tempo: 100,
  beatsPerChord: 4,
  mode: 'major',
  texture: 1,
  register: { center: 64, bassCenter: 43 },
  quality: { triad: 1, seventh: 1, ninth: 1, sus: 1, add9: 1, sixth: 1, dim: 1, aug: 1 },
  degree: {},
  motion: { fifthDown: 1, stepwise: 1, thirdRelated: 1, static: 1 },
  adventure: 0.3,
  inversion: 1,      // weight of inversions and passing basses (C/E, C/G, Am/G)
  core: { vl: 1, dist: 1, res: 1, out: 1 }, // weights of the scorer's parts: voice leading, distance, resolution, lead-in
  dominantPull: 1,   // how much the genre expects dominants and their resolution (techno 0.1, jazz 1.5)
  cadence: 1,        // how much the place in the phrase asks for cadences (hypnotic genres: little)
  fn: { 'D>PD': 0.8, 'D>T': 1.1, 'PD>D': 1.1 }, // function steps T / PD / D / C (colour); 1 = neutral
  idioms: [],        // typical progressions (engine/idioms.js); family and subgenre lists are joined
  vocab: { major: [], minor: [] }, // extra chords in the pool, in roman numerals (bVII7, iv7, v…)
  passing: 0.3,      // passing diminished chords (♯i°7, ♯ii°7, ♯iv°7): gospel, jazz, musical
  tritoneSub: 0.25,  // tritone substitute ♭II7 for V7: jazz, bossa, neo-soul
};

// ------------------------------------------------------------------ idiom banks
// seq: roman numerals in the idiom's mode. An idiom without strictMode is also read in the relative key
// of the other mode: I–V–vi–IV becomes i–VI–III–VII in A minor. loop: it repeats; w: weight.
const I = (id, name, seq, opt = {}) => ({ id, name, seq, loop: false, w: 1, ...opt });
const POP_IDIOMS = [
  I('axis', 'the four-chord loop', ['I', 'V', 'vi', 'IV'], { loop: true, mode: 'major' }),
  I('doowop', 'the doo-wop loop', ['I', 'vi', 'IV', 'V'], { loop: true, mode: 'major', w: 0.9 }),
  I('deceptivePop', 'the deceptive turn', ['IV', 'V', 'vi'], { mode: 'major', strictMode: true, w: 0.8 }),
  I('minorRock', 'the minor loop', ['i', 'VII', 'VI', 'VII'], { loop: true, mode: 'minor', strictMode: true, w: 0.8 }),
];
const MINOR_IV = I('ivI', 'the minor iv', ['IV', 'iv', 'I'], { mode: 'major', strictMode: true, w: 0.9 });
const BALLAD_IDIOMS = [
  MINOR_IV,
  I('descBass', 'the descending bass', ['I', 'V/3', 'vi', 'I/5', 'IV'], { mode: 'major' }),
  I('minorDesc', 'the descending bass', ['i', 'III/5', 'VI'], { mode: 'minor', strictMode: true, w: 0.9 }),
  I('canon', 'the Pachelbel canon', ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'], { mode: 'major', w: 0.8 }),
];
const JPOP_IDIOMS = [
  I('royalRoad', 'the royal road', ['IV', 'V', 'iii', 'vi'], { loop: true, mode: 'major' }),
  I('royalRoad2', 'the royal road', ['IV', 'V', 'vi'], { mode: 'major', strictMode: true, w: 0.8 }),
];
const SOUL_IDIOMS = [
  I('iiVI', 'ii–V–I', ['ii7', 'V7', 'Imaj7'], { mode: 'major' }),
  I('backdoor', 'the backdoor cadence', ['iv7', 'bVII7', 'Imaj7'], { mode: 'major', strictMode: true }),
  I('twoOfUs', 'the “Just the Two of Us” loop', ['IVmaj7', 'V7/vi', 'vi7', 'v7', 'V7/IV'], { loop: true, mode: 'major', strictMode: true, w: 0.9 }),
  I('soulDesc', 'the soul descent', ['IVmaj7', 'iii7', 'vi7'], { mode: 'major', w: 0.9 }),
  I('soulLoop', 'the soul loop', ['Imaj7', 'vi7', 'ii7', 'V7'], { loop: true, mode: 'major', w: 0.8 }),
  I('minorVamp', 'the minor vamp', ['i7', 'iv7'], { loop: true, mode: 'minor', strictMode: true, w: 0.7 }),
  I('minorIiV', 'the minor ii–V', ['iiø7', 'V7', 'i7'], { mode: 'minor', strictMode: true, w: 0.8 }),
];
const SOUL_VOCAB = { major: ['iv7', 'bVII7', 'v7'], minor: ['v7', 'IV7'] };
const JAZZ_IDIOMS = [
  I('iiVIj', 'the ii–V–I', ['ii7', 'V7', 'Imaj7'], { mode: 'major', strictMode: true }),
  I('turnaround', 'the turnaround', ['Imaj7', 'V7/ii', 'ii7', 'V7'], { loop: true, mode: 'major', strictMode: true, w: 0.9 }),
  I('iiiVI', 'the circle-of-fifths chain', ['iii7', 'V7/ii', 'ii7', 'V7', 'Imaj7'], { mode: 'major', strictMode: true, w: 0.9 }),
  I('tritone', 'the tritone substitute', ['ii7', 'bII7', 'Imaj7'], { mode: 'major', strictMode: true, w: 0.9 }),
  I('passingDimJ', 'the passing diminished', ['Imaj7', '#i°7', 'ii7', 'V7'], { mode: 'major', strictMode: true, w: 0.8 }),
  I('VofV', 'the V of V', ['V7/V', 'V7', 'Imaj7'], { mode: 'major', strictMode: true, w: 0.8 }),
  I('minorIiVj', 'the minor ii–V–i', ['iiø7', 'V7', 'i'], { mode: 'minor', strictMode: true }),
];
const FILM_IDIOMS = [
  I('epic', 'the epic minor loop', ['i', 'VI', 'III', 'VII'], { loop: true, mode: 'minor', strictMode: true }),
  I('andalusian', 'the Andalusian cadence', ['i', 'VII', 'VI', 'V'], { mode: 'minor', strictMode: true }),
  I('heroic', 'the heroic cadence', ['I', 'bVI', 'bVII', 'I'], { mode: 'major', strictMode: true }),
  I('riseMinor', 'the rising minor cadence', ['i', 'VI', 'VII', 'i'], { mode: 'minor', strictMode: true, w: 0.9 }),
  I('dorian', 'the dorian vamp', ['i', 'IV'], { loop: true, mode: 'minor', strictMode: true, w: 0.8 }),
  I('minorPlagal', 'the minor plagal cadence', ['I', 'iv', 'I'], { mode: 'major', strictMode: true, w: 0.8 }),
  I('mediant', 'the chromatic mediant', ['I', 'III'], { loop: true, mode: 'major', strictMode: true, w: 0.7 }),
  I('mediantFlat', 'the chromatic mediant', ['I', 'bVI'], { loop: true, mode: 'major', strictMode: true, w: 0.6 }),
];
const FILM_VOCAB = { major: ['III', 'bIII', 'bVI', 'bVII', 'iv'], minor: ['IV', 'bII'] };
const HYPNO_IDIOMS = [
  I('hypnoLoop', 'the minor loop', ['i', 'VI', 'III', 'VII'], { loop: true, mode: 'minor', strictMode: true, w: 0.9 }),
  I('hypnoLoop2', 'the minor loop', ['i', 'VII', 'VI', 'VII'], { loop: true, mode: 'minor', strictMode: true, w: 0.9 }),
  I('vampVI', 'the two-chord vamp', ['i', 'VI'], { loop: true, mode: 'minor', strictMode: true, w: 0.8 }),
  I('vampiv', 'the two-chord vamp', ['i', 'iv'], { loop: true, mode: 'minor', strictMode: true, w: 0.7 }),
  I('vampIII', 'the two-chord vamp', ['i', 'III'], { loop: true, mode: 'minor', strictMode: true, w: 0.6 }),
  I('phrygian', 'the phrygian vamp', ['i', 'bII'], { loop: true, mode: 'minor', strictMode: true, w: 0.6 }),
  I('vampv', 'the two-chord vamp', ['i', 'v'], { loop: true, mode: 'minor', strictMode: true, w: 0.6 }),
];
const HYPNO = { idioms: HYPNO_IDIOMS, vocab: { major: [], minor: ['v', 'bII'] },
  core: { vl: 1.4, dist: 1.2, res: 0.3 }, fn: { 'T>D': 0.6, 'D>T': 0.8, 'T>C': 1.2, 'C>T': 1.2, 'D>PD': 1 } };
const ROCK_IDIOMS = [
  I('doublePlagal', 'the double plagal cadence', ['bVII', 'IV', 'I'], { mode: 'major', strictMode: true }),
  I('mixoLoop', 'the mixolydian loop', ['I', 'bVII', 'IV', 'I'], { loop: true, mode: 'major', strictMode: true, w: 0.9 }),
  MINOR_IV,
  I('rockLoop', 'the rock loop', ['I', 'IV', 'V', 'IV'], { loop: true, mode: 'major', strictMode: true, w: 0.7 }),
  I('VIVI', 'the reverse cadence', ['V', 'IV', 'I'], { mode: 'major', strictMode: true, w: 0.7 }),
  I('riseMinorR', 'the rising minor cadence', ['i', 'VI', 'VII', 'i'], { mode: 'minor', strictMode: true, w: 0.9 }),
  I('minorRockR', 'the minor loop', ['i', 'VII', 'VI', 'VII'], { loop: true, mode: 'minor', strictMode: true, w: 0.8 }),
];

/** Some idioms of another bank, by id. */
const pick = (bank, ...ids) => bank.filter(x => ids.includes(x.id));
const GOSPEL_IDIOMS = [
  I('gospelWalk', 'the gospel walk-up', ['IV', '#iv°7', 'I/5'], { mode: 'major', strictMode: true }),
  I('gospelTurn', 'the gospel turn', ['I', 'V7/IV', 'IV', 'iv'], { mode: 'major', strictMode: true, w: 0.9 }),
  I('threeSix', 'the 3–6–2–5–1', ['iii7', 'V7/ii', 'ii7', 'V7', 'I'], { mode: 'major', strictMode: true }),
  I('amen', 'the Amen cadence', ['IV', 'I'], { mode: 'major', strictMode: true, w: 0.6 }),
];
const GOSPEL_VOCAB = { major: ['#iv°7', 'V7/IV', 'iv', 'iv7', 'bVII7', 'v7'], minor: ['v7', 'IV7'] };
const FUNK_IDIOMS = [
  I('funkDorian', 'the dorian vamp', ['i7', 'IV7'], { loop: true, mode: 'minor', strictMode: true }),
  I('funkStep', 'the two-chord vamp', ['i7', 'VII'], { loop: true, mode: 'minor', strictMode: true, w: 0.8 }),
  I('funkFour', 'the two-chord vamp', ['I7', 'IV7'], { loop: true, mode: 'major', strictMode: true, w: 0.9 }),
  I('funkMixo', 'the mixolydian vamp', ['I7', 'bVII'], { loop: true, mode: 'major', strictMode: true, w: 0.8 }),
];
const BOSSA_IDIOMS = [
  I('bossaOpening', 'the bossa opening', ['Imaj7', 'V7/V', 'ii7', 'bII7'], { mode: 'major', strictMode: true }),
  I('bossaOpeningV', 'the bossa opening', ['Imaj7', 'V7/V', 'ii7', 'V7'], { mode: 'major', strictMode: true, w: 0.9 }),
  ...pick(JAZZ_IDIOMS, 'iiVIj', 'tritone', 'passingDimJ', 'iiiVI', 'minorIiVj'),
];
const SALSA_IDIOMS = [
  I('montunoMinor', 'the montuno loop', ['i', 'iv', 'V7', 'iv'], { loop: true, mode: 'minor', strictMode: true }),
  I('montunoMajor', 'the montuno loop', ['I', 'IV', 'V', 'IV'], { loop: true, mode: 'major', strictMode: true }),
  ...pick(FILM_IDIOMS, 'andalusian'), ...pick(JAZZ_IDIOMS, 'minorIiVj'),
];
const GROOVE_IDIOMS = [
  I('mbube', 'the mbube loop', ['I', 'IV', 'I/5', 'V'], { loop: true, mode: 'major', strictMode: true, w: 0.9 }),
  I('vampIii', 'the two-chord vamp', ['I', 'ii'], { loop: true, mode: 'major', strictMode: true, w: 0.8 }),
  I('vampIIV', 'the two-chord vamp', ['I', 'IV'], { loop: true, mode: 'major', strictMode: true, w: 0.7 }),
  I('vampiVII', 'the two-chord vamp', ['i', 'VII'], { loop: true, mode: 'minor', strictMode: true, w: 0.8 }),
  ...pick(HYPNO_IDIOMS, 'vampiv'),
];
const TRAP_IDIOMS = [
  I('darkLoop', 'the dark minor loop', ['i', 'VI', 'iv', 'V'], { loop: true, mode: 'minor', strictMode: true }),
  I('darkCadence', 'the dark cadence', ['VI', 'V', 'i'], { mode: 'minor', strictMode: true, w: 0.9 }),
  ...pick(HYPNO_IDIOMS, 'vampVI', 'vampiv', 'phrygian'),
];
const CLASSICAL_IDIOMS = [
  I('authentic', 'the authentic cadence', ['IV', 'V', 'I'], { mode: 'major', strictMode: true, w: 0.9 }),
  I('authenticMinor', 'the authentic cadence', ['iv', 'V', 'i'], { mode: 'minor', strictMode: true, w: 0.9 }),
  I('sixFour', 'the cadential six-four', ['ii', 'I/5', 'V', 'I'], { mode: 'major', strictMode: true }),
  I('sixFourMinor', 'the cadential six-four', ['iv', 'i/5', 'V', 'i'], { mode: 'minor', strictMode: true }),
  I('circle', 'the circle of fifths', ['I', 'IV', 'vii°', 'iii', 'vi', 'ii', 'V', 'I'], { mode: 'major', strictMode: true }),
  I('circleMinor', 'the circle of fifths', ['i', 'iv', 'VII', 'III', 'VI', 'ii°', 'V', 'i'], { mode: 'minor', strictMode: true }),
  I('lament', 'the lament bass', ['i', 'v/3', 'iv/3', 'V'], { mode: 'minor', strictMode: true, w: 0.9 }),
  I('folia', 'La Folia', ['i', 'V', 'i', 'VII', 'III', 'VII', 'i', 'V'], { mode: 'minor', strictMode: true, w: 0.8 }),
  I('neapolitan', 'the Neapolitan cadence', ['bII', 'V', 'i'], { mode: 'minor', strictMode: true, w: 0.8 }),
  ...pick(BALLAD_IDIOMS, 'canon'),
];

export const GENRE_FAMILIES = [
  // Pop: diatonic four-chord loops (I V vi IV), triads plus add9/sus colour, few borrowings.
  {
    id: 'pop',
    name: 'Pop',
    profile: { idioms: [...POP_IDIOMS, { ...MINOR_IV, w: 0.6 }], dominantPull: 0.9, cadence: 0.8, inversion: 0.8,
      tempo: 110, texture: 0, adventure: 0.2,
      quality: { add9: 1.3, sus: 1.3, seventh: 0.7, ninth: 0.6, dim: 0.4, aug: 0.3 },
      degree: { I: 1.4, IV: 1.4, V: 1.4, vi: 1.5, ii: 0.9, iii: 0.6, 'vii°': 0.3 },
      motion: { stepwise: 1.2, static: 0.8 },
    },
    subgenres: [
      { id: 'pop.modern', name: 'Modern pop (radio)', profile: {} },
      {
        id: 'pop.ballad', name: 'Pop / piano ballad',
        profile: { idioms: BALLAD_IDIOMS, passing: 0.9, inversion: 1.3,
          tempo: 72, texture: 1, adventure: 0.35, register: { center: 62 },
          quality: { seventh: 1.0, sixth: 1.1 },
          degree: { iii: 1.0, iv: 1.3, 'V/vi': 1.3, 'V/V': 1.1, 'V/IV': 1.3 },
        },
      },
      {
        id: 'pop.indie', name: 'Indie / bedroom / dream pop',
        profile: {
          tempo: 100, texture: 1, adventure: 0.4,
          quality: { seventh: 1.3, add9: 1.4, sus: 1.2 },
          degree: { iii: 1.2, iv: 1.3, bVII: 1.2, II: 1.2 },
          motion: { thirdRelated: 1.2 },
        },
      },
      {
        id: 'pop.kpop', name: 'K-pop',
        profile: {
          tempo: 120, texture: 1, adventure: 0.4,
          quality: { seventh: 1.3, ninth: 1.0 },
          degree: { iii: 1.2, 'V/vi': 1.3, 'V/V': 1.2, iv: 1.2, VI: 1.4, VII: 1.3, III: 1.2 },
        },
      },
      {
        id: 'pop.jpop', name: 'J-pop / anime (royal road)',
        profile: { idioms: JPOP_IDIOMS,
          tempo: 130, texture: 1, adventure: 0.4,
          quality: { seventh: 1.3 },
          degree: { IV: 1.6, V: 1.5, iii: 1.6, vi: 1.5, 'V/vi': 1.4, 'V/V': 1.2 },
          motion: { stepwise: 1.3 },
        },
      },
      {
        id: 'pop.musical', name: 'Musical theatre / Broadway',
        profile: { passing: 1.5, inversion: 1.3,
          tempo: 96, texture: 1, adventure: 0.45,
          quality: { sixth: 1.3, seventh: 1.0, dim: 1.0, aug: 1.2 },
          degree: { ii: 1.3, iv: 1.2, 'vii°': 0.8, 'V/V': 1.4, 'V/ii': 1.3, 'V/vi': 1.2 },
          motion: { fifthDown: 1.3 },
        },
      },
    ],
  },

  // Retro & synthwave: 80s minor loops built on bVI-bVII (VI-VII in minor), mostly triads/sus, rarely dominant V.
  {
    id: 'retro',
    name: 'Retro & synthwave',
    profile: { inversion: 0.6,
      tempo: 100, mode: 'minor', texture: 1, adventure: 0.25,
      register: { bassCenter: 38 },
      quality: { triad: 1.2, sus: 1.2, add9: 1.2, dim: 0.4, aug: 0.4 },
      degree: { i: 1.3, VI: 1.6, VII: 1.6, III: 1.3, iv: 1.2, 'ii°': 0.4, V: 0.7, bVI: 1.5, bVII: 1.5 },
      motion: { stepwise: 1.3 },
    },
    subgenres: [
      { id: 'retro.synthwave', name: 'Synthwave / outrun', profile: { ...HYPNO, dominantPull: 0.5, cadence: 0.5,} },
      {
        id: 'retro.darksynth', name: 'Darksynth',
        profile: { idioms: [...TRAP_IDIOMS, ...pick(FILM_IDIOMS, 'andalusian'), ...pick(HYPNO_IDIOMS, 'hypnoLoop2')], vocab: { minor: ['bII'] },
          tempo: 115, texture: 0, adventure: 0.35,
          quality: { triad: 1.4, seventh: 0.6, dim: 0.8, aug: 0.8 },
          degree: { bII: 1.4, V: 1.1, 'ii°': 0.8, iv: 1.3 },
          motion: { static: 1.3 },
        },
      },
      {
        id: 'retro.synthpop', name: '80s synth-pop',
        profile: { idioms: [...POP_IDIOMS, ...pick(ROCK_IDIOMS, 'mixoLoop')],
          tempo: 118, mode: 'major', texture: 0,
          quality: { sus: 1.3 },
          degree: { I: 1.3, IV: 1.3, V: 1.3, vi: 1.4 },
        },
      },
      {
        id: 'retro.citypop', name: 'City pop',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB, passing: 1.0, tritoneSub: 1.2,
          tempo: 105, mode: 'major', texture: 1, adventure: 0.55,
          quality: { triad: 0.5, seventh: 1.9, ninth: 1.6, sixth: 1.2, add9: 1.2, sus: 1.1, dim: 0.8, aug: 0.8 },
          degree: {
            I: 1.2, ii: 1.5, iii: 1.3, IV: 1.5, V: 1.4, vi: 1.3, iv: 1.2,
            'V/V': 1.4, 'V/vi': 1.6, 'V/ii': 1.3, bVI: 1.0, bVII: 1.0,
          },
          motion: { fifthDown: 1.5, stepwise: 1.1 },
        },
      },
      {
        id: 'retro.chillwave', name: 'Chillwave / vaporwave',
        profile: { idioms: [...pick(SOUL_IDIOMS, 'soulDesc', 'soulLoop', 'minorVamp'), ...pick(ROCK_IDIOMS, 'ivI')],
          tempo: 90, mode: 'major', texture: 2, adventure: 0.4,
          quality: { triad: 0.7, seventh: 1.5, ninth: 1.4, add9: 1.4, sus: 1.3 },
          degree: { IV: 1.3, iii: 1.2, iv: 1.3, II: 1.2 },
          motion: { static: 1.3 },
        },
      },
    ],
  },

  // Hip-hop: minor 2-4 chord loops, i-iv / i-VI, sampled 7ths; long chords, lots of repetition.
  {
    id: 'hiphop',
    name: 'Hip-hop',
    profile: { passing: 0.2, inversion: 0.4,
      tempo: 90, mode: 'minor', texture: 1, adventure: 0.3,
      register: { center: 62, bassCenter: 36 },
      quality: { triad: 0.9, seventh: 1.3, ninth: 1.1, aug: 0.5 },
      degree: { i: 1.4, iv: 1.3, VI: 1.3, v: 1.1, V: 1.1, III: 1.1, VII: 1.1 },
      motion: { static: 1.4, stepwise: 1.2 },
    },
    subgenres: [
      {
        id: 'hiphop.boombap', name: 'Boom bap / jazzy hip-hop',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB,
          adventure: 0.4,
          quality: { triad: 0.7, seventh: 1.6, ninth: 1.4, sixth: 1.2 },
          degree: { iv: 1.4, VI: 1.4, IV: 1.3, 'ii°': 1.0, ii: 1.3 },
          motion: { fifthDown: 1.2 },
        },
      },
      {
        id: 'hiphop.trap', name: 'Trap',
        profile: { idioms: TRAP_IDIOMS, vocab: { minor: ['bII'] }, cadence: 0.6,
          tempo: 140, beatsPerChord: 8, texture: 0, adventure: 0.25,
          register: { center: 66, bassCenter: 33 },
          quality: { triad: 1.3, seventh: 0.8, ninth: 0.6, dim: 1.1 },
          degree: { i: 1.5, V: 1.4, VI: 1.4, 'ii°': 0.9, bII: 1.2 },
          motion: { static: 1.6 },
        },
      },
      {
        id: 'hiphop.drill', name: 'Drill (UK / NY)',
        profile: { idioms: TRAP_IDIOMS, vocab: { minor: ['bII'] }, cadence: 0.6,
          tempo: 142, beatsPerChord: 8, texture: 0, adventure: 0.3,
          register: { center: 66, bassCenter: 33 },
          quality: { triad: 1.3, seventh: 0.8, ninth: 0.6, dim: 1.2 },
          degree: { i: 1.5, V: 1.5, VI: 1.3, 'ii°': 1.0, bII: 1.3 },
          motion: { static: 1.6 },
        },
      },
      {
        id: 'hiphop.melodic', name: 'Melodic rap / pluggnb',
        profile: { idioms: [...POP_IDIOMS, ...pick(SOUL_IDIOMS, 'soulDesc')], cadence: 0.7,
          tempo: 145, adventure: 0.35,
          quality: { seventh: 1.5, ninth: 1.3 },
          degree: { IV: 1.2, VI: 1.4, III: 1.3, VII: 1.2 },
        },
      },
    ],
  },

  // R&B, soul & funk: extended chords (7/9/6), ii-V motion and secondary dominants; funk = one-chord dorian vamps.
  {
    id: 'rnb',
    name: 'R&B, soul & funk',
    profile: { passing: 1.1, tritoneSub: 1.0, inversion: 1.0,
      tempo: 95, texture: 1, adventure: 0.45,
      register: { center: 62 },
      quality: { triad: 0.6, seventh: 1.6, ninth: 1.4, sixth: 1.2, add9: 1.1, sus: 1.1 },
      degree: {
        ii: 1.4, iii: 1.2, IV: 1.3, V: 1.2, vi: 1.2, iv: 1.2,
        'V/V': 1.2, 'V/vi': 1.2, 'V/ii': 1.2,
      },
      motion: { fifthDown: 1.4, stepwise: 1.1 },
    },
    subgenres: [
      {
        id: 'rnb.motown', name: 'Classic soul / Motown',
        profile: { idioms: [...SOUL_IDIOMS, ...pick(POP_IDIOMS, 'doowop')], vocab: SOUL_VOCAB,
          tempo: 110, texture: 0, adventure: 0.3,
          quality: { triad: 1.2, seventh: 1.1, ninth: 0.7 },
          degree: { I: 1.3, IV: 1.4, V: 1.3, vi: 1.3, ii: 1.2, 'V/V': 1.3 },
        },
      },
      {
        id: 'rnb.contemporary', name: 'Contemporary R&B',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB,
          tempo: 90, mode: 'minor', adventure: 0.4,
          degree: { i: 1.3, iv: 1.4, VI: 1.3, III: 1.2, VII: 1.1, IV: 1.2, v: 1.2 },
          motion: { static: 1.2 },
        },
      },
      {
        id: 'rnb.neosoul', name: 'Neo-soul',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB, core: { vl: 1.2, res: 0.8 }, dominantPull: 0.8, passing: 1.1, tritoneSub: 1.4,
          tempo: 85, beatsPerChord: 2, texture: 2, adventure: 0.7,
          quality: { triad: 0.3, seventh: 1.9, ninth: 1.9, sus: 1.3, dim: 0.9, aug: 1.0 },
          degree: {
            I: 1.2, ii: 1.6, iii: 1.4, IV: 1.5, V: 1.3, vi: 1.3, iv: 1.3,
            'V/V': 1.5, 'V/vi': 1.5, 'V/ii': 1.4, bVII: 1.2, bVI: 1.2, bII: 1.2, II: 1.2,
          },
          motion: { fifthDown: 1.6, stepwise: 1.4, thirdRelated: 1.1 },
        },
      },
      {
        id: 'rnb.gospel', name: 'Gospel',
        profile: { idioms: [...GOSPEL_IDIOMS, ...SOUL_IDIOMS], vocab: GOSPEL_VOCAB, passing: 1.8, tritoneSub: 1.3, inversion: 1.4,
          tempo: 76, beatsPerChord: 2, adventure: 0.65,
          quality: { seventh: 1.6, ninth: 1.6, sixth: 1.7, dim: 2.0, aug: 1.1 },
          degree: {
            IV: 1.6, ii: 1.4, iii: 1.2, iv: 1.4, 'vii°': 1.0,
            'V/ii': 1.8, 'V/IV': 1.8, 'V/V': 1.5, 'V/vi': 1.5, 'V/iii': 1.2,
          },
          motion: { fifthDown: 1.7, stepwise: 1.4 },
        },
      },
      {
        id: 'rnb.funk', name: 'Funk',
        profile: { idioms: FUNK_IDIOMS, vocab: { major: ['I7', 'IV7', 'bVII'], minor: ['v7', 'IV7'] }, dominantPull: 0.6, cadence: 0.6,
          tempo: 105, beatsPerChord: 8, mode: 'minor', adventure: 0.35,
          quality: { seventh: 1.7, ninth: 1.6, sus: 1.2 },
          degree: { i: 1.6, IV: 1.8, iv: 0.8, VII: 1.2, v: 1.0 },
          motion: { static: 1.8 },
        },
      },
      {
        id: 'rnb.disco', name: 'Disco / nu-disco / French house',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB,
          tempo: 120, mode: 'minor', adventure: 0.4,
          quality: { seventh: 1.6, ninth: 1.3 },
          degree: { i: 1.4, iv: 1.4, VII: 1.3, VI: 1.3, III: 1.2, IV: 1.2 },
          motion: { fifthDown: 1.3, static: 1.2 },
        },
      },
    ],
  },

  // Jazz & blues: ii-V-I cycles, sevenths everywhere, secondary dominants and tritone subs (bII); blues = I7-IV7-V7.
  {
    id: 'jazz',
    name: 'Jazz & blues',
    profile: { idioms: JAZZ_IDIOMS, core: { vl: 0.9, res: 1.3 }, dominantPull: 1.5, fn: { 'D>T': 1.25, 'PD>D': 1.2, 'D>PD': 0.65, 'T>D': 0.9 }, passing: 1.4, tritoneSub: 1.6, inversion: 0.9,
      tempo: 120, texture: 1, adventure: 0.7,
      register: { center: 62, bassCenter: 40 },
      quality: { triad: 0.3, seventh: 2.0, ninth: 1.6, sixth: 1.4, add9: 0.8, dim: 1.2, aug: 1.1 },
      degree: {
        I: 1.4, ii: 1.8, iii: 1.2, IV: 1.0, V: 1.7, vi: 1.3,
        'V/ii': 1.5, 'V/V': 1.5, 'V/vi': 1.4, 'V/iii': 1.2, 'V/IV': 1.3,
        bII: 1.3, bVII: 1.1, iv: 1.2, 'ii°': 1.6, v: 0.6, 'V/iv': 1.3,
      },
      motion: { fifthDown: 1.9, stepwise: 1.1 },
    },
    subgenres: [
      { id: 'jazz.standards', name: 'Jazz standards / swing (ii–V–I)', profile: { tempo: 140 } },
      {
        id: 'jazz.ballad', name: 'Jazz ballad',
        profile: { inversion: 1.2,
          tempo: 64, beatsPerChord: 2, texture: 2, adventure: 0.75,
          quality: { ninth: 1.8, dim: 1.3, aug: 1.2 },
        },
      },
      {
        id: 'jazz.modal', name: 'Modal jazz / fusion',
        profile: {
          tempo: 120, beatsPerChord: 16, mode: 'minor', texture: 2, adventure: 0.6,
          quality: { sus: 1.8, ninth: 1.6, seventh: 1.6, dim: 0.4, aug: 0.4 },
          degree: { i: 1.6, IV: 1.4, VII: 1.3, bII: 1.2, II: 1.5, V: 0.8, 'ii°': 0.6 },
          motion: { fifthDown: 0.7, stepwise: 1.5, thirdRelated: 1.3, static: 1.6 },
        },
      },
      {
        id: 'jazz.smooth', name: 'Smooth jazz / jazz-funk',
        profile: {
          tempo: 95, texture: 2, adventure: 0.5,
          quality: { seventh: 1.7, ninth: 1.8, sus: 1.4, dim: 0.6, aug: 0.6 },
          degree: { IV: 1.5, iii: 1.3, ii: 1.6, V: 1.1 },
          motion: { fifthDown: 1.4, stepwise: 1.3, static: 1.2 },
        },
      },
      {
        id: 'jazz.blues', name: 'Blues (12-bar)',
        profile: {
          tempo: 100, adventure: 0.4,
          quality: { triad: 0.6, seventh: 2.0, ninth: 1.3, sixth: 1.1, sus: 0.7, add9: 0.5, aug: 0.6, dim: 0.8 },
          degree: {
            I: 1.8, IV: 1.8, V: 1.7, ii: 1.0, vi: 0.6, iii: 0.4, 'vii°': 0.3,
            'V/V': 1.1, 'V/IV': 1.6, bVII: 1.1, bIII: 1.0, iv: 1.1, bII: 0.8,
            i: 1.6, 'ii°': 0.8, VI: 1.2,
          },
          motion: { fifthDown: 1.5, stepwise: 0.8, thirdRelated: 0.5, static: 1.4 },
        },
      },
    ],
  },

  // House: minor m7/m9 stabs and 1-2 chord loops; piano/soulful branches lean on major ii-IV-V and gospel moves.
  {
    id: 'house',
    name: 'House',
    profile: { ...HYPNO, dominantPull: 0.3, cadence: 0.3, inversion: 0.6,
      tempo: 124, mode: 'minor', texture: 1, adventure: 0.35,
      register: { center: 62, bassCenter: 36 },
      quality: { triad: 0.7, seventh: 1.6, ninth: 1.4, sus: 1.1 },
      degree: { i: 1.5, iv: 1.4, VI: 1.2, VII: 1.2, III: 1.1, v: 1.2, IV: 1.1, ii: 1.3, vi: 1.3 },
      motion: { static: 1.4, stepwise: 1.1 },
    },
    subgenres: [
      {
        id: 'house.piano', name: 'Classic / piano house',
        profile: { idioms: [...POP_IDIOMS, ...pick(SOUL_IDIOMS, 'soulDesc')],
          mode: 'major', adventure: 0.3,
          quality: { triad: 1.0, seventh: 1.4, sixth: 1.1, add9: 1.2 },
          degree: { I: 1.3, IV: 1.5, V: 1.3, vi: 1.4, ii: 1.3, iii: 1.1, 'V/vi': 1.1 },
          motion: { static: 1.0 },
        },
      },
      {
        id: 'house.deep', name: 'Deep house',
        profile: {
          tempo: 122, beatsPerChord: 8, texture: 2, adventure: 0.4,
          quality: { seventh: 1.8, ninth: 1.8 },
          motion: { static: 1.6 },
        },
      },
      {
        id: 'house.soulful', name: 'Soulful / jazzy house',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB, passing: 0.9, tritoneSub: 0.9,
          tempo: 122, mode: 'major', texture: 2, adventure: 0.55,
          quality: { ninth: 1.8, sixth: 1.3 },
          degree: { ii: 1.6, V: 1.2, iii: 1.3, IV: 1.5, 'V/V': 1.3, 'V/vi': 1.3 },
          motion: { fifthDown: 1.5, static: 1.1 },
        },
      },
      {
        id: 'house.melodic', name: 'Melodic / progressive house',
        profile: {
          tempo: 122, beatsPerChord: 8, adventure: 0.3,
          register: { center: 66 },
          quality: { triad: 1.0, add9: 1.4, sus: 1.5, seventh: 1.1, ninth: 1.1 },
          degree: { VI: 1.5, III: 1.4, VII: 1.4, iv: 1.3 },
          motion: { stepwise: 1.2, static: 1.3 },
        },
      },
      {
        id: 'house.tech', name: 'Tech house / minimal',
        profile: {
          tempo: 126, beatsPerChord: 16, adventure: 0.15,
          quality: { triad: 0.8, seventh: 1.5, ninth: 1.3, sus: 1.4 },
          degree: { i: 1.8, iv: 1.1, VI: 0.8, III: 0.7, VII: 0.9 },
          motion: { fifthDown: 0.7, stepwise: 0.8, thirdRelated: 0.6, static: 2.0 },
        },
      },
    ],
  },

  // Techno & trance: minor, very few chords held for bars (i-VI-III-VII at most), sus/triads, phrygian bII in psy.
  {
    id: 'techno',
    name: 'Techno & trance',
    profile: { ...HYPNO, dominantPull: 0.1, cadence: 0.2, passing: 0.1, tritoneSub: 0.1, inversion: 0.35,
      tempo: 125, beatsPerChord: 8, mode: 'minor', texture: 1, adventure: 0.2,
      register: { center: 67, bassCenter: 36 },
      quality: { triad: 1.2, sus: 1.4, seventh: 0.9, ninth: 0.8, add9: 1.2, sixth: 0.5, dim: 0.4, aug: 0.4 },
      degree: { i: 1.7, VI: 1.5, III: 1.3, VII: 1.4, iv: 1.3, v: 1.0, V: 0.7, 'ii°': 0.4, IV: 0.8, bII: 1.0 },
      motion: { fifthDown: 0.8, stepwise: 1.2, thirdRelated: 1.1, static: 1.6 },
    },
    subgenres: [
      {
        id: 'techno.brejcha', name: 'Melodic techno (Brejcha-style)',
        profile: {
          tempo: 124, texture: 0, adventure: 0.15,
          register: { center: 72 },
          quality: { triad: 1.4, sus: 1.2, seventh: 0.6, ninth: 0.5 },
          motion: { static: 1.8 },
        },
      },
      {
        id: 'techno.afterlife', name: 'Melodic house & techno (Afterlife)',
        profile: {
          tempo: 123, beatsPerChord: 16, texture: 2, adventure: 0.25,
          register: { center: 64 },
          quality: { sus: 1.6, add9: 1.5, ninth: 1.2 },
          degree: { VI: 1.6, III: 1.4, bII: 1.2 },
        },
      },
      {
        id: 'techno.hypnotic', name: 'Hypnotic / peak-time techno',
        profile: {
          tempo: 135, beatsPerChord: 16, texture: 0, adventure: 0.15,
          register: { center: 60, bassCenter: 33 },
          quality: { triad: 1.0, sus: 1.6, seventh: 0.8 },
          degree: { i: 2.0, VI: 0.7, III: 0.6, VII: 0.8, iv: 1.0, v: 1.1, bII: 1.5 },
          motion: { fifthDown: 0.5, stepwise: 1.0, thirdRelated: 0.6, static: 2.0 },
        },
      },
      {
        id: 'techno.trance', name: 'Trance (uplifting / vocal)',
        profile: {
          tempo: 138, texture: 0, adventure: 0.3,
          register: { center: 66 },
          quality: { triad: 1.4, sus: 1.5, add9: 1.3, seventh: 0.6 },
          degree: { i: 1.5, VI: 1.7, VII: 1.6, III: 1.4, iv: 1.3, V: 0.8 },
          motion: { stepwise: 1.4, static: 0.9 },
        },
      },
      {
        id: 'techno.psytrance', name: 'Psytrance',
        profile: {
          tempo: 145, beatsPerChord: 16, texture: 0, adventure: 0.15,
          register: { center: 64, bassCenter: 33 },
          quality: { triad: 1.0, sus: 1.3, seventh: 0.5, ninth: 0.4, dim: 0.8 },
          degree: { i: 2.0, bII: 1.9, iv: 0.9, v: 1.0, VI: 0.8, VII: 0.8, III: 0.5, V: 0.9 },
          motion: { fifthDown: 0.4, stepwise: 1.3, thirdRelated: 0.5, static: 2.0 },
        },
      },
    ],
  },

  // EDM & mainstage: big simple triad/sus/add9 loops (vi-IV-I-V, i-VI-III-VII); future bass adds lush 7/9 stacks.
  {
    id: 'edm',
    name: 'EDM & mainstage',
    profile: { idioms: POP_IDIOMS, passing: 0.2, inversion: 0.6,
      tempo: 128, mode: 'minor', texture: 0, adventure: 0.15,
      register: { center: 66 },
      quality: { triad: 1.5, sus: 1.4, add9: 1.3, seventh: 0.6, ninth: 0.5, sixth: 0.6, dim: 0.3, aug: 0.3 },
      degree: {
        i: 1.4, VI: 1.6, III: 1.5, VII: 1.6, iv: 1.2, v: 0.8, 'ii°': 0.3,
        I: 1.5, IV: 1.6, V: 1.5, vi: 1.6, iii: 0.7,
      },
      motion: { stepwise: 1.3, static: 0.8 },
    },
    subgenres: [
      {
        id: 'edm.bigroom', name: 'Big room / festival',
        profile: { adventure: 0.1, motion: { static: 1.1 } },
      },
      {
        id: 'edm.progressive', name: 'Progressive / pop-dance (Avicii-style)',
        profile: {
          tempo: 126, mode: 'major', adventure: 0.2,
          quality: { add9: 1.4 },
          degree: { I: 1.6, V: 1.6, ii: 1.0 },
        },
      },
      {
        id: 'edm.futurebass', name: 'Future bass',
        profile: { idioms: JPOP_IDIOMS,
          tempo: 150, mode: 'major', texture: 2, adventure: 0.4,
          quality: { triad: 0.6, seventh: 1.7, ninth: 1.6, sus: 1.2, add9: 1.4 },
          degree: { I: 1.2, ii: 1.3, iii: 1.3, IV: 1.6, vi: 1.4, 'V/vi': 1.2, iv: 1.2 },
          motion: { stepwise: 1.2 },
        },
      },
      {
        id: 'edm.melodicbass', name: 'Melodic dubstep / melodic bass',
        profile: {
          tempo: 150, texture: 1, adventure: 0.25,
          quality: { add9: 1.4, seventh: 1.0 },
          degree: { VI: 1.6, VII: 1.5, III: 1.4, iv: 1.3 },
        },
      },
    ],
  },

  // Breakbeat & UK: minor m7/m9 at fast tempos; liquid/garage are harmonically rich, neuro is near-static.
  {
    id: 'breaks',
    name: 'Breakbeat & UK bass',
    profile: { inversion: 0.6,
      tempo: 174, beatsPerChord: 8, mode: 'minor', texture: 1, adventure: 0.35,
      register: { bassCenter: 36 },
      quality: { seventh: 1.4, ninth: 1.3 },
      degree: { i: 1.4, iv: 1.4, VI: 1.3, III: 1.2, VII: 1.2, v: 1.2 },
      motion: { static: 1.3 },
    },
    subgenres: [
      {
        id: 'breaks.liquid', name: 'Liquid drum & bass',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB,
          texture: 2, adventure: 0.5,
          quality: { triad: 0.5, seventh: 1.8, ninth: 1.8, sixth: 1.1 },
          degree: { IV: 1.3, 'V/iv': 1.2, ii: 1.4, 'V/V': 1.2 },
          motion: { fifthDown: 1.4, stepwise: 1.2 },
        },
      },
      {
        id: 'breaks.neuro', name: 'Dancefloor DnB / neurofunk',
        profile: { idioms: pick(HYPNO_IDIOMS, 'vampVI', 'vampiv', 'vampv', 'phrygian'), vocab: HYPNO.vocab, dominantPull: 0.4, cadence: 0.4,
          beatsPerChord: 16, texture: 0, adventure: 0.15,
          register: { center: 60, bassCenter: 33 },
          quality: { triad: 1.0, sus: 1.4, seventh: 0.7, ninth: 0.8 },
          degree: { i: 2.0, bII: 1.5, VI: 0.9, III: 0.6, V: 1.0 },
          motion: { static: 2.0 },
        },
      },
      {
        id: 'breaks.ukg', name: 'UK garage / 2-step',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB,
          tempo: 132, beatsPerChord: 4, adventure: 0.4,
          quality: { triad: 0.4, seventh: 1.9, ninth: 1.6 },
          degree: { i: 1.5, iv: 1.5, v: 1.4, VI: 1.3, IV: 1.2 },
          motion: { fifthDown: 1.2 },
        },
      },
      {
        id: 'breaks.futuregarage', name: 'Future garage / UK bass',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB, cadence: 0.6,
          tempo: 135, texture: 2, adventure: 0.4,
          quality: { seventh: 1.6, ninth: 1.7, sus: 1.4, add9: 1.3 },
          degree: { VI: 1.5, III: 1.3 },
          motion: { static: 1.5 },
        },
      },
    ],
  },

  // Chill, ambient & lo-fi: maj7/m9 colour, ii-V and borrowed iv; ambient = drifting, static, lydian/mediant moves.
  {
    id: 'chill',
    name: 'Chill, ambient & lo-fi',
    profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB, core: { vl: 1.2, res: 0.8 }, dominantPull: 0.7, cadence: 0.6, inversion: 0.8,
      tempo: 85, texture: 1, adventure: 0.45,
      register: { center: 62 },
      quality: { triad: 0.5, seventh: 1.8, ninth: 1.6, sixth: 1.3, sus: 1.2, add9: 1.3 },
      degree: { ii: 1.4, iii: 1.3, IV: 1.5, V: 1.1, vi: 1.3, iv: 1.3, 'V/vi': 1.2 },
      motion: { fifthDown: 1.3, stepwise: 1.2 },
    },
    subgenres: [
      {
        id: 'chill.lofi', name: 'Lo-fi / chillhop',
        profile: {
          tempo: 80, adventure: 0.5,
          degree: { ii: 1.6, 'V/V': 1.2, 'V/ii': 1.2 },
          motion: { fifthDown: 1.5 },
        },
      },
      {
        id: 'chill.ambient', name: 'Ambient',
        profile: {
          tempo: 70, beatsPerChord: 16, texture: 2, adventure: 0.35,
          register: { center: 66, bassCenter: 38 },
          quality: { triad: 0.8, sus: 1.7, add9: 1.6, ninth: 1.6, seventh: 1.4, dim: 0.3, aug: 0.6 },
          degree: { I: 1.5, IV: 1.6, vi: 1.3, II: 1.4, bVII: 1.2, V: 0.7 },
          motion: { fifthDown: 0.6, stepwise: 1.3, thirdRelated: 1.5, static: 1.8 },
        },
      },
      {
        id: 'chill.downtempo', name: 'Downtempo / trip-hop',
        profile: {
          tempo: 90, mode: 'minor', adventure: 0.45,
          quality: { seventh: 1.5, ninth: 1.2, dim: 1.0, aug: 0.9 },
          degree: { i: 1.5, iv: 1.4, VI: 1.4, V: 1.2, bII: 1.2, III: 1.1, VII: 1.0 },
          motion: { static: 1.4 },
        },
      },
      {
        id: 'chill.lounge', name: 'Chillout / lounge',
        profile: {
          tempo: 100, texture: 2,
          quality: { seventh: 1.8, ninth: 1.7 },
          degree: { ii: 1.5, IV: 1.4, 'V/V': 1.2 },
        },
      },
    ],
  },

  // Afro, Latin & Caribbean: groove-led loops; amapiano/bossa jazz-rich (7/9/6, ii-V), reggaeton/reggae simple triads.
  {
    id: 'afrolatin',
    name: 'Afro, Latin & Caribbean',
    profile: { inversion: 0.6,
      tempo: 105, texture: 1, adventure: 0.3,
      quality: { seventh: 1.3, ninth: 1.1 },
      degree: { I: 1.4, IV: 1.5, V: 1.3, vi: 1.3, ii: 1.4 },
      motion: { stepwise: 1.2, static: 1.3 },
    },
    subgenres: [
      {
        id: 'afrolatin.afrobeats', name: 'Afrobeats / afropop',
        profile: { idioms: [...GROOVE_IDIOMS, ...pick(POP_IDIOMS, 'axis'), ...pick(SOUL_IDIOMS, 'soulDesc')], cadence: 0.7,
          adventure: 0.25,
          quality: { seventh: 1.4, ninth: 1.2, add9: 1.2 },
          degree: { IV: 1.6, ii: 1.5, vi: 1.4, iii: 1.2, V: 0.9 },
          motion: { stepwise: 1.4, static: 1.2 },
        },
      },
      {
        id: 'afrolatin.amapiano', name: 'Amapiano',
        profile: { idioms: SOUL_IDIOMS, vocab: SOUL_VOCAB, cadence: 0.7,
          tempo: 113, mode: 'minor', texture: 2, adventure: 0.5,
          register: { center: 62, bassCenter: 36 },
          quality: { triad: 0.4, seventh: 1.9, ninth: 1.8, sixth: 1.2 },
          degree: { i: 1.5, iv: 1.5, IV: 1.3, III: 1.3, VI: 1.4, VII: 1.2, v: 1.3, ii: 1.6 },
          motion: { fifthDown: 1.4, static: 1.2 },
        },
      },
      {
        id: 'afrolatin.afrohouse', name: 'Afro house',
        profile: { idioms: [...pick(HYPNO_IDIOMS, 'hypnoLoop2', 'vampVI', 'vampv'), ...pick(SOUL_IDIOMS, 'minorVamp')], dominantPull: 0.5, cadence: 0.5,
          tempo: 122, beatsPerChord: 8, mode: 'minor', adventure: 0.25,
          register: { bassCenter: 36 },
          quality: { sus: 1.4, seventh: 1.4, ninth: 1.3 },
          degree: { i: 1.6, VI: 1.4, VII: 1.3, iv: 1.3, III: 1.2 },
          motion: { static: 1.6 },
        },
      },
      {
        id: 'afrolatin.reggaeton', name: 'Reggaeton / dembow',
        profile: { idioms: POP_IDIOMS,
          tempo: 95, mode: 'minor', texture: 0, adventure: 0.2,
          quality: { triad: 1.4, seventh: 0.8, ninth: 0.6, add9: 1.1, sus: 1.1 },
          degree: { i: 1.5, VI: 1.6, III: 1.4, VII: 1.6, iv: 1.3, V: 1.0 },
          motion: { stepwise: 1.3 },
        },
      },
      {
        id: 'afrolatin.bossa', name: 'Bossa nova / MPB',
        profile: { idioms: BOSSA_IDIOMS, dominantPull: 1.3, fn: { 'D>T': 1.2, 'PD>D': 1.2 }, passing: 1.2, tritoneSub: 1.5,
          tempo: 130, texture: 2, adventure: 0.65,
          register: { center: 62, bassCenter: 40 },
          quality: { triad: 0.3, seventh: 2.0, ninth: 1.8, sixth: 1.6, dim: 1.2, aug: 0.9 },
          degree: {
            I: 1.4, ii: 1.7, V: 1.6, 'V/V': 1.6, 'V/ii': 1.4, bII: 1.3, iv: 1.2, bVII: 1.2,
            'ii°': 1.7, 'V/iv': 1.4, VI: 1.2,
          },
          motion: { fifthDown: 1.8, stepwise: 1.3, static: 1.0 },
        },
      },
      {
        id: 'afrolatin.salsa', name: 'Salsa / son / Latin pop',
        profile: { idioms: SALSA_IDIOMS, dominantPull: 1.3,
          tempo: 180, mode: 'minor',
          quality: { triad: 1.2, seventh: 1.3, sixth: 1.3, dim: 1.0 },
          degree: { i: 1.5, iv: 1.5, V: 1.8, VI: 1.1, 'ii°': 1.1, v: 0.5, I: 1.5, IV: 1.5, 'V/V': 1.2 },
          motion: { fifthDown: 1.5, static: 1.2 },
        },
      },
      {
        id: 'afrolatin.reggae', name: 'Reggae / dancehall',
        profile: { idioms: [...GROOVE_IDIOMS, ...pick(POP_IDIOMS, 'axis')], cadence: 0.6,
          tempo: 80, texture: 0, adventure: 0.15,
          quality: { triad: 1.4, seventh: 0.9, sus: 0.7, ninth: 0.5, dim: 0.3, aug: 0.3 },
          degree: { I: 1.5, IV: 1.6, ii: 1.3, bVII: 1.2, i: 1.5, iv: 1.4, VII: 1.4, v: 1.2 },
          motion: { stepwise: 1.3, static: 1.4 },
        },
      },
    ],
  },

  // Rock, folk & country: guitar triads, I-IV-V plus mixolydian/aeolian bVII-bVI; punk pure triads, metal phrygian bII.
  {
    id: 'rock',
    name: 'Rock, folk & country',
    profile: { idioms: ROCK_IDIOMS, dominantPull: 0.7, cadence: 0.8, fn: { 'D>PD': 1.1, 'PD>T': 1.3, 'C>PD': 1.2, 'D>T': 1 }, inversion: 0.9,
      tempo: 120, texture: 0, adventure: 0.3,
      register: { center: 60, bassCenter: 40 },
      quality: { triad: 1.6, seventh: 0.7, ninth: 0.5, sus: 1.3, add9: 1.2, sixth: 0.6, dim: 0.3, aug: 0.5 },
      degree: {
        I: 1.5, IV: 1.5, V: 1.4, vi: 1.3, ii: 0.9, iii: 0.8, 'vii°': 0.3,
        bVII: 1.4, bVI: 1.2, bIII: 1.1,
        i: 1.4, VI: 1.4, VII: 1.5, III: 1.3, iv: 1.2, v: 1.1,
      },
      motion: { stepwise: 1.3, fifthDown: 1.1 },
    },
    subgenres: [
      { id: 'rock.poprock', name: 'Pop-rock / arena rock', profile: { adventure: 0.25, degree: { vi: 1.5 } } },
      {
        id: 'rock.indie', name: 'Indie / alternative rock',
        profile: {
          tempo: 125, texture: 1, adventure: 0.45,
          quality: { add9: 1.4, seventh: 1.0, sus: 1.4 },
          degree: { iii: 1.2, iv: 1.3, II: 1.2, bVI: 1.3 },
          motion: { thirdRelated: 1.2 },
        },
      },
      {
        id: 'rock.punk', name: 'Punk / pop-punk',
        profile: {
          tempo: 170, adventure: 0.1,
          quality: { triad: 2.0, seventh: 0.2, ninth: 0.2, sixth: 0.2, add9: 0.4, sus: 0.6, dim: 0.2, aug: 0.2 },
          degree: { I: 1.8, IV: 1.8, V: 1.8, vi: 1.4, ii: 0.5, iii: 0.4, 'vii°': 0.2, bVII: 1.2 },
        },
      },
      {
        id: 'rock.metal', name: 'Metal',
        profile: {
          tempo: 140, mode: 'minor', adventure: 0.4,
          register: { center: 57, bassCenter: 36 },
          quality: { triad: 1.3, sus: 1.2, seventh: 0.4, ninth: 0.3, dim: 1.2, aug: 0.6 },
          degree: { i: 1.7, bII: 1.6, VI: 1.5, VII: 1.4, v: 1.3, V: 1.1, III: 1.1, iv: 1.2, 'ii°': 0.9 },
          motion: { stepwise: 1.4, thirdRelated: 1.1, static: 1.4 },
        },
      },
      {
        id: 'rock.folk', name: 'Folk / singer-songwriter',
        profile: { inversion: 1.2,
          tempo: 100, adventure: 0.2,
          register: { center: 62 },
          quality: { triad: 1.5, sus: 1.5, add9: 1.4 },
          degree: { vi: 1.4, ii: 1.1, iii: 1.0, 'V/V': 1.1, bVII: 1.1 },
        },
      },
      {
        id: 'rock.country', name: 'Country',
        profile: { inversion: 1.2,
          tempo: 110, adventure: 0.2,
          quality: { triad: 1.6, seventh: 1.0, sixth: 1.1, sus: 1.0 },
          degree: { I: 1.7, IV: 1.6, V: 1.6, ii: 1.0, vi: 1.1, 'V/V': 1.4, 'V/IV': 1.1, bVII: 0.9 },
          motion: { fifthDown: 1.4 },
        },
      },
    ],
  },

  // Film & games: minor/modal with chromatic-mediant (third-related) moves, bVI/bVII, picardy; horror adds dim/aug and bII.
  {
    id: 'film',
    name: 'Film & games',
    profile: { idioms: FILM_IDIOMS, vocab: FILM_VOCAB, core: { vl: 1.1, dist: 0.7, res: 0.8 }, dominantPull: 0.6, cadence: 0.7, fn: { 'PD>T': 1.2, 'C>T': 1.2, 'D>T': 1, 'D>PD': 0.9 }, passing: 0.9, inversion: 1.25,
      tempo: 90, beatsPerChord: 8, mode: 'minor', texture: 1, adventure: 0.45,
      register: { center: 60, bassCenter: 38 },
      quality: { triad: 1.4, sus: 1.4, add9: 1.2, seventh: 0.8, ninth: 0.9, dim: 0.8, aug: 0.9, sixth: 0.8 },
      degree: {
        i: 1.5, VI: 1.6, III: 1.3, VII: 1.3, iv: 1.4, IV: 1.1, bII: 1.1, I: 1.2,
        bVI: 1.4, bVII: 1.3, bIII: 1.2, II: 1.2,
      },
      motion: { fifthDown: 0.9, stepwise: 1.2, thirdRelated: 1.6, static: 1.2 },
    },
    subgenres: [
      {
        id: 'film.trailer', name: 'Epic / trailer',
        profile: {
          tempo: 100, texture: 0, adventure: 0.4,
          register: { center: 57, bassCenter: 33 },
          quality: { triad: 1.7, sus: 1.6 },
          degree: { i: 1.6, VI: 1.8, III: 1.4, VII: 1.4, bII: 1.2 },
          motion: { static: 1.3 },
        },
      },
      {
        id: 'film.emotional', name: 'Emotional score (piano & strings)',
        profile: { inversion: 1.4,
          tempo: 70, beatsPerChord: 4, mode: 'major', adventure: 0.4,
          register: { center: 62 },
          quality: { add9: 1.5, sus: 1.3, seventh: 1.0 },
          degree: { I: 1.4, IV: 1.5, vi: 1.5, iii: 1.3, ii: 1.2, V: 1.1, iv: 1.5, 'V/vi': 1.2, bVI: 1.3 },
          motion: { stepwise: 1.3, thirdRelated: 1.2 },
        },
      },
      {
        id: 'film.suspense', name: 'Suspense / horror',
        profile: {
          tempo: 80, adventure: 0.75,
          register: { center: 58, bassCenter: 34 },
          quality: { triad: 1.0, dim: 1.8, aug: 1.6, sus: 1.2, seventh: 0.9 },
          degree: { i: 1.5, bII: 1.7, 'ii°': 1.4, V: 1.2, VI: 1.2, iv: 1.2, III: 0.7, VII: 0.7 },
          motion: { fifthDown: 0.6, stepwise: 1.5, thirdRelated: 1.8, static: 1.5 },
        },
      },
      {
        id: 'film.fantasy', name: 'Fantasy / adventure',
        profile: {
          tempo: 100, beatsPerChord: 4, mode: 'major', adventure: 0.5, texture: 0,
          register: { center: 64 },
          quality: { add9: 1.3 },
          degree: { I: 1.4, IV: 1.3, vi: 1.3, bVI: 1.5, bVII: 1.5, II: 1.5, iv: 1.3 },
          motion: { thirdRelated: 1.7 },
        },
      },
      {
        id: 'film.games', name: 'Video game (JRPG, chiptune)',
        profile: {
          tempo: 130, beatsPerChord: 4, mode: 'major', texture: 0,
          register: { center: 64 },
          quality: { triad: 1.2, seventh: 1.3, add9: 1.2 },
          degree: { IV: 1.5, V: 1.4, iii: 1.3, vi: 1.4, bVI: 1.4, bVII: 1.4, 'V/vi': 1.3, 'V/V': 1.2, iv: 1.2 },
          motion: { fifthDown: 1.2, stepwise: 1.3, thirdRelated: 1.4 },
        },
      },
    ],
  },

  // Classical: functional triads, V/V-V-I cadences, vii° and circle-of-fifths sequences; romantic adds chromaticism.
  {
    id: 'classical',
    name: 'Classical',
    profile: { passing: 1.2, tritoneSub: 0.2, inversion: 1.4,
      tempo: 90, texture: 0, adventure: 0.3,
      register: { center: 62, bassCenter: 41 },
      quality: { triad: 1.8, seventh: 1.0, ninth: 0.4, sus: 0.6, add9: 0.3, sixth: 0.6, dim: 1.3, aug: 0.6 },
      degree: {
        I: 1.5, V: 1.7, IV: 1.3, ii: 1.3, vi: 1.2, iii: 0.8, 'vii°': 1.3,
        'V/V': 1.5, 'V/vi': 1.1, 'V/ii': 1.1, iv: 1.0, bII: 1.0,
        i: 1.5, 'ii°': 1.3, VI: 1.2, III: 1.1, VII: 0.9, v: 0.6, 'V/III': 1.1, 'V/iv': 1.1,
      },
      motion: { fifthDown: 1.7, stepwise: 1.1, thirdRelated: 0.8, static: 0.6 },
    },
    subgenres: [
      {
        id: 'classical.baroque', name: 'Baroque (circle of fifths, Pachelbel)',
        profile: { idioms: CLASSICAL_IDIOMS, vocab: { minor: ['bII'] }, dominantPull: 1.4, fn: { 'D>T': 1.25, 'PD>D': 1.25, 'D>PD': 0.6 },
          beatsPerChord: 2, adventure: 0.25,
          quality: { triad: 2.0, sus: 0.4 },
          degree: { V: 1.9, 'V/V': 1.7, 'vii°': 1.5, ii: 1.4, vi: 1.3, iii: 1.0 },
          motion: { fifthDown: 2.0 },
        },
      },
      {
        id: 'classical.romantic', name: 'Classical & Romantic era',
        profile: { idioms: [...CLASSICAL_IDIOMS, ...pick(FILM_IDIOMS, 'minorPlagal', 'mediantFlat')], vocab: { major: ['iv', 'bVI', 'III'], minor: ['bII'] }, dominantPull: 1.3, fn: { 'D>T': 1.2, 'PD>D': 1.2, 'D>PD': 0.7 },
          tempo: 80, texture: 1, adventure: 0.55,
          quality: { seventh: 1.3, ninth: 0.7, dim: 1.5, aug: 1.1 },
          degree: { 'V/V': 1.5, 'V/ii': 1.3, 'V/vi': 1.3, 'V/IV': 1.2, iv: 1.3, bVI: 1.3, bII: 1.3, 'ii°': 1.1 },
          motion: { thirdRelated: 1.3 },
        },
      },
      {
        id: 'classical.neoclassical', name: 'Neoclassical / minimalist piano (Einaudi-style)',
        profile: { idioms: [...pick(POP_IDIOMS, 'axis', 'minorRock'), ...pick(BALLAD_IDIOMS, 'minorDesc', 'canon'), ...pick(CLASSICAL_IDIOMS, 'lament'), ...pick(FILM_IDIOMS, 'riseMinor')],
          tempo: 72, mode: 'minor', texture: 1, adventure: 0.15,
          quality: { triad: 1.4, add9: 1.5, sus: 1.3, seventh: 0.9, dim: 0.4 },
          degree: { i: 1.5, VI: 1.7, III: 1.5, VII: 1.5, iv: 1.3, V: 0.9, 'ii°': 0.5 },
          motion: { fifthDown: 1.0, stepwise: 1.3, static: 1.3 },
        },
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Lookup helpers

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Returns a new object: plain objects merge recursively, everything else replaces.
/** A subgenre adds its idioms to its family's (other arrays replace). */
function withIdioms(profile, fam = {}, leaf = {}) {
  const ids = new Set();
  profile.idioms = [...(fam.idioms || []), ...(leaf.idioms || [])].filter(x => !ids.has(x.id) && ids.add(x.id));
  return profile;
}

function deepMerge(base, over) {
  const out = {};
  for (const [k, v] of Object.entries(base)) out[k] = isPlainObject(v) ? deepMerge({}, v) : v;
  if (!over) return out;
  for (const [k, v] of Object.entries(over)) {
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMerge(out[k], v)
      : isPlainObject(v) ? deepMerge({}, v)
      : v;
  }
  return out;
}

const FAMILY_BY_ID = new Map(GENRE_FAMILIES.map((f) => [f.id, f]));
const LEAF_BY_ID = new Map();
for (const f of GENRE_FAMILIES) for (const s of f.subgenres) LEAF_BY_ID.set(s.id, { family: f, leaf: s });

export function getGenre(id) {
  const fam = FAMILY_BY_ID.get(id);
  if (fam) {
    return {
      id: fam.id,
      familyId: fam.id,
      name: fam.name,
      profile: deepMerge(DEFAULT_PROFILE, fam.profile),
    };
  }
  const hit = LEAF_BY_ID.get(id) || LEAF_BY_ID.get(DEFAULT_GENRE_ID);
  return {
    id: hit.leaf.id,
    familyId: hit.family.id,
    name: hit.leaf.name,
    profile: withIdioms(deepMerge(deepMerge(DEFAULT_PROFILE, hit.family.profile), hit.leaf.profile), hit.family.profile, hit.leaf.profile),
  };
}
