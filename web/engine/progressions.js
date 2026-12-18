// Typical progressions per genre, used to write the example songs (demo.js).
//
// Each style lists phrases for every part of a song, in roman numerals of the genre's own mode (see
// parseRoman in idioms.js). A chord lasts the genre's usual length unless it says otherwise ("I7:8" = 8
// beats). A chorus is "loop | close": the loop is its hook, the close answers it and ends on the tonic.

const style = (verse, lift, chorus, bridge) => ({ verse, lift, chorus, bridge });

const POP = style(
  ['I V vi IV', 'I vi IV V', 'I iii vi IV', 'I IV vi V'],
  ['ii IV vi V', 'IV V vi V', 'ii vi IV V'],
  ['I V vi IV | vi IV V I', 'IV I V vi | IV I V I', 'vi IV I V | vi IV V I'],
  ['vi iii IV V', 'ii vi IV V']);
const BALLAD = style(
  ['I V/3 vi IV', 'I iii IV iv', 'I V/3 vi I/5'],
  ['ii vi IV V', 'IV iii ii V'],
  ['I V vi IV | ii IV V I', 'IV V vi I/3 | IV iv V I'],
  ['vi V IV iv', 'ii iii IV V']);
const JPOP = style(
  ['I V/3 vi IV', 'I V vi iii', 'I iii IV V'],
  ['ii iii IV V', 'IV iv bVI bVII'],
  ['IVmaj7 V7 iii7 vi7 | ii7 IVmaj7 V7 I', 'IV V iii vi | ii IV V I'],
  ['vi iii IV V', 'bVI bVII IV V']);
const MUSICAL = style(
  ['I vi ii V7', 'I V/3 vi I/5', 'I iii IV V'],
  ['ii vi V7/V V7', 'IV iii ii V7'],
  ['I V7/vi vi IV | ii I/5 V7 I', 'IV V iii vi | ii I/5 V7 I'],
  ['iv bVII bIII V7', 'vi iii IV V7']);
const SYNTHPOP = style(
  ['I V vi IV', 'I iii IV V', 'I bVII IV V'],
  ['ii IV vi V', 'IV V vi V'],
  ['vi IV I V | vi IV V I', 'IV V vi iii | IV ii V I'],
  ['bVI bVII IV V', 'vi iii IV V']);
const DREAMY = style(
  ['I iii IV iv', 'I vi ii IV', 'Imaj7 IVmaj7 vi7 iii7'],
  ['ii7 IVmaj7 vi7 V', 'IVmaj7 iii7 ii7 V'],
  ['IVmaj7 iii7 vi7 V | ii7 IV iv I', 'IVmaj7 I V vi7 | ii7 IV V I'],
  ['vi iii IV bVII', 'bVI bIII IV V']);
const SOUL = style(
  ['Imaj7 vi7 ii7 V7', 'Imaj7 iii7 IVmaj7 V7', 'Imaj7 V7/vi vi7 IVmaj7'],
  ['ii7 iii7 IVmaj7 V7', 'IVmaj7 iii7 ii7 V7'],
  ['IVmaj7 V7/vi vi7 v7 | IVmaj7 iv7 bVII7 Imaj7', 'ii7 V7 iii7 vi7 | ii7 iv7 bVII7 Imaj7'],
  ['vi7 iii7 IVmaj7 V7', 'bVImaj7 bVII7 iii7 V7/ii']);
const GOSPEL = style(
  ['I V7/vi vi7 V7/IV IV #iv°7 I/5 V7', 'I V/3 vi7 I/5 IV I/3 ii7 V7'],
  ['ii7 iii7 IVmaj7 V7', 'IV #iv°7 I/5 V7'],
  ['IVmaj7 V7 iii7 vi7 | ii7 I/5 V7 I', 'I V7/vi vi7 V7/IV | IV #iv°7 V7 I'],
  ['vi7 V7/V V7 V7/ii', 'iii7 V7/ii ii7 V7']);
const MOTOWN = style(
  ['I vi IV V', 'I ii IV V', 'I IV ii V'],
  ['ii V iii vi ii IV ii V', 'IV I/3 ii V'],
  ['I V vi IV | ii IV V I', 'IV V iii vi | ii IV V I'],
  ['vi iii IV V', 'IV iii ii V']);
const JAZZ = style(
  ['Imaj7 V7/ii ii7 V7', 'Imaj7 #i°7 ii7 V7', 'Imaj7 vi7 ii7 V7'],
  ['iv7 bVII7 iii7 V7/ii', 'iiiø7 V7/ii ii7 V7/ii'],
  ['ii7 V7 iii7 V7/ii | ii7 iv7 bVII7 Imaj7', 'ii7 bII7 Imaj7 V7/ii | V7/V ii7 V7 Imaj7'],
  ['V7/vi V7/ii V7/V V7']);
const BLUES = style(
  ['I7:4 IV7:4 I7:8 IV7:8 I7:8 V7:4 IV7:4 I7:4 V7:4', 'I7:16 IV7:8 I7:8 V7:4 IV7:4 I7:4 V7:4'],
  ['IV7 #iv°7 I7/5 V7'],
  ['| I7:4 IV7:4 I7:8 IV7:8 I7:8 ii7:4 V7:4 I7:8', '| I7:16 IV7:8 I7:8 V7:4 IV7:4 I7:8'],
  ['IV7:8 I7:8 V7/V:8 V7:8']);
const BOSSA = style(
  ['Imaj7 V7/V ii7 bII7', 'Imaj7 #i°7 ii7 V7', 'Imaj7 vi7 ii7 V7'],
  ['iv7 bVII7 iii7 V7/ii'],
  ['ii7 V7 iii7 V7/ii | ii7 iv7 bVII7 Imaj7', 'ii7 V7 Imaj7 V7/ii | ii7 bII7 V7 Imaj7'],
  ['bIIImaj7 bVImaj7 ii7 V7', 'IVmaj7 iv7 iii7 V7/ii']);
const AMBIENT = style(
  ['Imaj7 IVmaj7', 'Imaj7 iii7', 'Imaj7 II'],
  ['ii7 IVmaj7', 'vi7 iii7'],
  ['IVmaj7 vi7 | iv Imaj7', 'IVmaj7 iii7 | ii7 Imaj7'],
  ['bVImaj7 bIIImaj7', 'vi7 V']);
const REGGAE = style(
  ['I IV V IV', 'I V vi IV', 'I vi ii V'],
  ['ii V ii V', 'IV iii ii V'],
  ['I V vi IV | I IV V I', 'IV V I vi | ii IV V I'],
  ['vi iii IV V', 'vi ii IV V']);
const ROCK = style(
  ['I bVII IV V', 'I IV vi V', 'I V IV V'],
  ['ii IV ii V', 'vi V IV V'],
  ['I V vi IV | I bVII IV I', 'vi IV I V | vi IV V I', 'IV I V vi | IV V bVII I'],
  ['vi iii IV V', 'bVI bVII IV V']);
const INDIE = style(
  ['I iii IV iv', 'I bVII IV V', 'I iii vi IV'],
  ROCK.lift,
  ['IV I V vi | IV iv V I', 'I V vi IV | I bVII IV I'],
  ROCK.bridge);
const PUNK = style(
  ['I V IV V', 'I IV V IV', 'I V vi IV'],
  ['ii IV ii V', 'vi V IV V'],
  ['I V vi IV | I IV V I', 'I IV vi V | I IV V I'],
  ['vi IV vi V', 'IV V vi V']);
const FOLK = style(
  ['I IV I V', 'I vi IV V', 'I V vi IV'],
  ['ii vi IV V', 'IV I/3 ii V'],
  ['IV I V vi | IV I V I', 'I IV I V | I IV V I'],
  ['vi iii IV V', 'IV I V7/V V']);
const EMOTIONAL = style(
  ['I V/3 vi IV', 'I iii IV iv', 'I vi IV ii'],
  ['ii vi IV V', 'IV I/3 ii V'],
  ['IV V vi I/3 | IV iv V I', 'I III vi IV | ii iv V I'],
  ['bVI bIII bVII IV', 'vi iii IV iv']);
const ADVENTURE = style(
  ['I bVII IV V', 'I II IV V', 'I V vi IV'],
  ['iv bVI bVII V', 'ii iii IV V'],
  ['I V vi IV | ii bVI bVII I', 'IV I V vi | IV bVI bVII I'],
  ['bIII bVII IV V', 'bVI bIII bVII V']);
const GAMES = style(
  ['I iii IV V', 'I V/3 vi IV', 'I bVII bVI bVII'],
  ['ii iii IV V', 'IV iv bVI bVII'],
  ['IV V iii vi | ii IV V I', 'I V vi IV | ii bVI bVII I', 'I iii IV V | vi bVI bVII I'],
  ['vi iii IV V', 'bIII bVII IV V']);
const BAROQUE = style(
  ['I V vi iii IV I IV V', 'I IV vii° iii vi ii IV V'],
  ['vi ii V7/V V', 'IV I/3 ii V'],
  ['I V/3 vi iii IV I/3 ii V | I/3 ii V7 I', 'I IV ii V | vi ii V7 I'],
  ['vi iii ii V', 'vi ii V I vi iii IV V']);
const ROMANTIC = style(
  ['I vi ii V7', 'I V7/vi vi iv', 'I V/3 vi I/5'],
  ['iv bVI ii V7', 'ii vi V7/V V7'],
  ['I III vi iv | ii I/5 V7 I', 'IV iv I/3 vi | ii I/5 V7 I'],
  ['bVI bIII iv V7', 'iii vi ii V7']);

const ANTHEM_MINOR = style(
  ['i VI III VII', 'i VII VI VII', 'i III VII VI', 'i VI iv VII'],
  ['iv VI iv VII', 'iv v VI VII'],
  ['VI VII i III | VI VII v i', 'i VI III VII | iv VI VII i', 'VI III VII i | VI iv VII i'],
  ['iv v VI VII', 'VI III iv VII']);
const DARK = style(
  ['i VII VI V', 'i bII VI VII', 'i iv VI V'],
  ['iv bII VI V', 'VI iv bII V'],
  ['i VI III VII | VI bII V i', 'VI VII i bII | VI iv V i'],
  ['iv VI bII V', 'VI III bII V']);
const TRAP = style(
  ['i VI iv V', 'i VI VII v', 'i iv VI V'],
  ['iv VI iv V', 'VI v iv V'],
  ['i VI III VII | iv VI V i', 'VI VII i v | VI iv V i'],
  ['iv III VI V', 'VI VII v V7']);
const SOUL_MINOR = style(
  ['i7 VImaj7 iv7 v7', 'i7 IIImaj7 VImaj7 v7', 'i7 iv7 VImaj7 V7'],
  ['iv7 v7 VImaj7 VII', 'VImaj7 iv7 iiø7 V7'],
  ['VImaj7 v7 i7 IIImaj7 | iv7 iiø7 V7 i7', 'iv7 VII IIImaj7 VImaj7 | iiø7 iv7 V7 i7'],
  ['iv7 VII IIImaj7 V7', 'VImaj7 VII v7 V7']);
const FUNK = style(
  ['i7 IV7', 'i7 VII'],
  ['iv7 v7', 'VImaj7 V7'],
  ['VImaj7 VII i7 IV7 | iv7 VII v7 i7', 'i7 III IV7 VImaj7 | iv7 VII V7 i7'],
  ['VImaj7 VII', 'iv7 V7']);
const DISCO = style(
  ['i7 iv7 VII IIImaj7 VImaj7 iiø7 Vsus4 V', 'i VII VI V', 'i7 iv7 VII v7'],
  ['iv v VI V', 'VI iv iiø7 V'],
  ['i iv VII III | VI iiø7 V7 i', 'VI VII i iv | VI VII V7 i'],
  ['VI VII III V', 'iv VII III V7']);
const SALSA = style(
  ['i iv V7 iv', 'i VII VI V', 'i iv iiø7 V7'],
  ['iv i/5 iiø7 V7', 'VI iv iiø7 V7'],
  ['i iv VII III | VI iiø7 V7 i', 'i VI iiø7 V7 | VI iv V7 i'],
  ['iv VII III V7', 'VI III iiø7 V7']);
const STATIC = style(
  ['i VI', 'i iv', 'i bII', 'i v'],
  ['iv VI', 'VI v'],
  ['VI VII | v i', 'i VI | iv i', 'VI iv | bII i'],
  ['VI v', 'bII iv']);
const MODAL = style(
  ['i7 IV7', 'i7 bIImaj7'],
  ['VImaj7 v7', 'iv7 v7'],
  ['iv7 VII7 | VImaj7 i7', 'i7 IV7 | bIImaj7 i7'],
  ['iv7 v7', 'VImaj7 bIImaj7']);
const TRAILER = style(
  ['i VI III VII', 'i VI iv V', 'i III VI VII'],
  ['iv VI iv V', 'iv bII VI V'],
  ['i VI III VII | VI iv V i', 'VI VII i III | iv VI VII i'],
  ['bII VI iv V', 'VI III iv V']);
const SUSPENSE = style(
  ['i bII iv V', 'i VI bII V', 'i #iv°7 VI V'],
  ['iv bII iiø7 V', 'VI #iv°7 iv V'],
  ['i VI bII #vii°7 | VI iiø7 V i', 'i bII VI V | iv bII #vii°7 i'],
  ['bII VI iv V', 'iv #iv°7 VI V']);
const NEOCLASSICAL = style(
  ['i VI III VII', 'i v/3 VI III', 'i VI iv v'],
  ['iv VI VII v', 'iv i/3 VI V'],
  ['VI III VII i | iv VI V i', 'i VI III VII | VI iv V i'],
  ['VI VII III V', 'iv VII III V']);

const STYLES = {
  'pop.modern': POP, 'pop.ballad': BALLAD, 'pop.indie': DREAMY, 'pop.kpop': JPOP, 'pop.jpop': JPOP, 'pop.musical': MUSICAL,
  'retro.synthwave': ANTHEM_MINOR, 'retro.darksynth': DARK, 'retro.synthpop': SYNTHPOP, 'retro.citypop': SOUL, 'retro.chillwave': DREAMY,
  'hiphop.boombap': SOUL_MINOR, 'hiphop.trap': TRAP, 'hiphop.drill': TRAP, 'hiphop.melodic': ANTHEM_MINOR,
  'rnb.motown': MOTOWN, 'rnb.contemporary': SOUL_MINOR, 'rnb.neosoul': SOUL, 'rnb.gospel': GOSPEL, 'rnb.funk': FUNK, 'rnb.disco': DISCO,
  'jazz.standards': JAZZ, 'jazz.ballad': JAZZ, 'jazz.modal': MODAL, 'jazz.smooth': SOUL, 'jazz.blues': BLUES,
  'house.piano': SYNTHPOP, 'house.deep': SOUL_MINOR, 'house.soulful': SOUL, 'house.melodic': ANTHEM_MINOR, 'house.tech': STATIC,
  'techno.brejcha': ANTHEM_MINOR, 'techno.afterlife': STATIC, 'techno.hypnotic': STATIC, 'techno.trance': ANTHEM_MINOR, 'techno.psytrance': STATIC,
  'edm.bigroom': ANTHEM_MINOR, 'edm.progressive': POP, 'edm.futurebass': JPOP, 'edm.melodicbass': ANTHEM_MINOR,
  'breaks.liquid': SOUL_MINOR, 'breaks.neuro': STATIC, 'breaks.ukg': SOUL_MINOR, 'breaks.futuregarage': SOUL_MINOR,
  'chill.lofi': SOUL, 'chill.ambient': AMBIENT, 'chill.downtempo': SOUL_MINOR, 'chill.lounge': SOUL,
  'afrolatin.afrobeats': POP, 'afrolatin.amapiano': SOUL_MINOR, 'afrolatin.afrohouse': SOUL_MINOR, 'afrolatin.reggaeton': ANTHEM_MINOR,
  'afrolatin.bossa': BOSSA, 'afrolatin.salsa': SALSA, 'afrolatin.reggae': REGGAE,
  'rock.poprock': ROCK, 'rock.indie': INDIE, 'rock.punk': PUNK, 'rock.metal': DARK, 'rock.folk': FOLK, 'rock.country': FOLK,
  'film.trailer': TRAILER, 'film.emotional': EMOTIONAL, 'film.suspense': SUSPENSE, 'film.fantasy': ADVENTURE, 'film.games': GAMES,
  'classical.baroque': BAROQUE, 'classical.romantic': ROMANTIC, 'classical.neoclassical': NEOCLASSICAL,
};

export const styleOf = genreId => STYLES[genreId] ?? null;
