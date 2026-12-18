// Piano figures from nineteenth-century songs, taken from the OpenScore Lieder Corpus (CC0),
// https://github.com/OpenScore/Lieder. Notes and rhythm are the composers'; loudness and small shifts in
// time were added here. The format is described in patterns-library.js.

export const SONG_PATTERNS = [
  // Schubert, Auflösung, D.807
  { id: 'rising-waves', name: 'Rising waves', kind: 'arp', group: 'fast', bars: 1,
    fits: ['classical.romantic', 'film.emotional', 'film.fantasy', 'house.melodic'], tags: ['schubert', 'auflösung'],
    events: [
      ['a', 5, 0, 0.288, 0.74], ['b', 'x', 0, 2, 0.78], ['a', 4, 0.249, 0.289, 0.6], ['a', 3, 0.508, 0.28, 0.61], ['a', 4, 0.75, 0.288, 0.62],
      ['a', 5, 1, 0.288, 0.71], ['a', 1, 1, 1.15, 0.56], ['a', 6, 1.257, 0.281, 0.62], ['a', 7, 1.509, 0.278, 0.6], ['a', 8, 1.75, 0.287, 0.62],
      ['a', 9, 2, 0.288, 0.77], ['b', 'x', 2, 2, 0.74], ['a', 8, 2.257, 0.281, 0.61], ['a', 9, 2.511, 0.276, 0.63], ['a', 8, 2.745, 0.292, 0.61],
      ['a', 9, 3, 0.575, 0.72], ['a', 1, 3, 1, 0.57],
    ] },
  // Schubert, Abschied
  { id: 'falling-eighths', name: 'Falling eighths', kind: 'arp', group: 'broken', bars: 1,
    fits: ['pop.ballad', 'film.emotional', 'classical.romantic', 'rock.indie'], tags: ['schubert', 'abschied'],
    events: [
      ['b', 'x', 0, 3, 0.77], ['a', 7, 0, 0.575, 0.76], ['a', 6, 0.5, 0.575, 0.6], ['a', 5, 0.511, 0.564, 0.44], ['a', 1, 1, 0.575, 0.58],
      ['a', 6, 1, 0.575, 0.69], ['a', 4, 1.496, 0.579, 0.41], ['a', 5, 1.502, 0.573, 0.6], ['a', 5, 2, 0.575, 0.78], ['a', 3, 2.504, 0.571, 0.43],
      ['a', 4, 2.511, 0.564, 0.59], ['b', 'x', 3, 0.5, 0.69], ['a', 4, 3, 0.575, 0.7], ['a', 3, 3.494, 0.506, 0.6], ['a', 2, 3.497, 0.503, 0.44],
      ['b', 'x', 3.503, 0.497, 0.61],
    ] },
  // Wolf, Heimweh
  { id: 'chord-echo', name: 'Chord and echo', kind: 'hands', group: 'classic', bars: 1,
    fits: ['film.emotional', 'classical.romantic', 'pop.musical', 'rock.poprock'], tags: ['wolf', 'heimweh'],
    events: [
      ['b', 'x', 0, 0.5, 0.75], ['a', 2, 0, 0.575, 0.63], ['a', 4, 0.014, 0.848, 0.64], ['a', 5, 0.028, 0.834, 0.76], ['a', 2, 0.496, 1.154, 0.61],
      ['b', 'x', 0.499, 1.501, 0.6], ['a', 4, 0.751, 0.286, 0.41], ['a', 5, 0.754, 0.284, 0.62], ['a', 7, 1, 1.15, 0.69], ['a', 1, 1.511, 0.564, 0.61],
      ['b', 'x', 2, 0.5, 0.78], ['a', 2, 2, 0.575, 0.63], ['a', 4, 2.014, 0.849, 0.63], ['a', 5, 2.028, 0.834, 0.76], ['a', 2, 2.503, 1.147, 0.62],
      ['b', 'x', 2.512, 1.488, 0.6], ['a', 5, 2.755, 0.283, 0.6], ['a', 4, 2.757, 0.28, 0.41], ['a', 7, 3, 1, 0.69], ['a', 1, 3.501, 0.499, 0.62],
    ] },
  // Schumann, Helft mir, ihr Schwestern
  { id: 'pairs-up-down', name: 'Pairs up and down', kind: 'arp', group: 'broken', bars: 1,
    fits: ['pop.modern', 'pop.jpop', 'classical.romantic', 'film.games'], tags: ['schumann'],
    events: [
      ['b', 'x', 0, 4, 0.78], ['a', 1, 0, 0.575, 0.6], ['a', 4, 0.014, 0.561, 0.64], ['a', 5, 0.028, 0.547, 0.74], ['a', 7, 0.495, 0.58, 0.63],
      ['a', 3, 0.501, 0.574, 0.4], ['a', 4, 1, 0.575, 0.55], ['a', 8, 1, 0.575, 0.71], ['a', 5, 1.496, 0.579, 0.42], ['a', 9, 1.505, 0.57, 0.59],
      ['a', 4, 2, 0.575, 0.64], ['a', 8, 2, 0.575, 0.78], ['a', 3, 2.511, 0.564, 0.44], ['a', 7, 2.511, 0.564, 0.62], ['a', 2, 3, 0.862, 0.55],
      ['a', 6, 3, 0.862, 0.68], ['a', 5, 3.743, 0.257, 0.62], ['a', 1, 3.748, 0.252, 0.4],
    ] },
  // Franz, Die Liebe hat gelogen!
  { id: 'descending-pairs', name: 'Descending pairs', kind: 'arp', group: 'broken', bars: 1,
    fits: ['pop.ballad', 'classical.neoclassical', 'film.suspense', 'jazz.ballad'], tags: ['franz'],
    events: [
      ['a', 3, 0, 4, 0.61], ['a', 4, 0.014, 3.986, 0.63], ['a', 7, 0.028, 3.972, 0.62], ['a', 8, 0.042, 3.958, 0.77], ['a', 7, 0.498, 1.152, 0.44],
      ['a', 8, 0.498, 1.152, 0.6], ['a', 2, 1, 1.15, 0.72], ['a', 6, 1.495, 1.155, 0.61], ['a', 1, 2, 1.15, 0.74], ['a', 5, 2.511, 1.139, 0.62],
      ['b', 'x', 3, 1, 0.72], ['a', 4, 3.493, 0.507, 0.63],
    ] },
  // Schubert, Die Forelle, Op.32, D550d
  { id: 'trout', name: 'Trout ripples', kind: 'arp', group: 'fast', bars: 0.5,
    fits: ['film.fantasy', 'film.games', 'classical.romantic', 'pop.jpop'], tags: ['schubert', 'forelle', 'water'],
    events: [
      ['b', 'x', 0, 1, 0.74], ['a', 2, 0.179, 0.179, 0.61], ['a', 4, 0.34, 0.185, 0.6], ['a', 1, 0.504, 0.571, 0.4], ['a', 2, 0.522, 0.553, 0.43],
      ['a', 3, 0.525, 0.166, 0.6], ['a', 5, 0.674, 0.184, 0.61], ['a', 4, 0.827, 0.198, 0.59], ['b', 'x', 1, 1, 0.72], ['a', 6, 1, 0.575, 0.68],
      ['a', 1, 1.507, 0.493, 0.44], ['a', 2, 1.508, 0.492, 0.44], ['a', 3, 1.538, 0.462, 0.44], ['a', 5, 1.554, 0.446, 0.62],
    ] },
  // Fauré, Rencontre
  { id: 'bright-top', name: 'Bright top', kind: 'arp', group: 'fast', bars: 1,
    fits: ['classical.romantic', 'film.emotional', 'edm.progressive', 'rnb.gospel'], tags: ['fauré', 'rencontre'],
    events: [
      ['b', 'x', 0, 2, 0.76], ['a', 1, 0.248, 0.29, 0.62], ['a', 3, 0.511, 0.277, 0.6], ['a', 5, 0.748, 0.29, 0.61], ['a', 2, 1, 0.288, 0.72],
      ['a', 4, 1.254, 0.283, 0.6], ['a', 8, 1.505, 0.282, 0.62], ['a', 6, 1.75, 0.288, 0.62], ['b', 'x', 2, 2, 0.76], ['a', 1, 2.247, 0.291, 0.6],
      ['a', 3, 2.513, 0.275, 0.63], ['a', 5, 2.756, 0.282, 0.63], ['a', 2, 3, 0.288, 0.72], ['a', 4, 3.247, 0.291, 0.62], ['a', 8, 3.496, 0.292, 0.61],
      ['a', 6, 3.754, 0.246, 0.62],
    ] },
  // Fauré, En sourdine
  { id: 'soft-wave', name: 'Soft wave', kind: 'arp', group: 'fast', bars: 1,
    fits: ['classical.neoclassical', 'chill.ambient', 'film.emotional', 'techno.afterlife'], tags: ['fauré', 'en', 'sourdine', 'soft'],
    events: [
      ['b', 'x', 0, 2, 0.78], ['a', 1, 0.253, 0.285, 0.59], ['a', 2, 0.502, 0.286, 0.59], ['a', 3, 0.756, 0.281, 0.61], ['a', 6, 1, 0.288, 0.7],
      ['a', 5, 1.253, 0.284, 0.62], ['a', 4, 1.5, 0.287, 0.62], ['a', 3, 1.744, 0.294, 0.6], ['b', 'x', 2, 2, 0.76], ['a', 1, 2.247, 0.29, 0.62],
      ['a', 2, 2.499, 0.289, 0.6], ['a', 3, 2.756, 0.281, 0.61], ['a', 6, 3, 0.288, 0.68], ['a', 5, 3.258, 0.279, 0.63], ['a', 4, 3.511, 0.276, 0.63],
      ['a', 3, 3.757, 0.243, 0.63],
    ] },
  // Schubert, Die Taubenpost
  { id: 'off-beat-chords', name: 'Chords on the off-beat', kind: 'hands', group: 'classic', bars: 1,
    fits: ['rock.country', 'rock.folk', 'pop.musical', 'afrolatin.reggae'], tags: ['schubert', 'taubenpost'],
    events: [
      ['b', 'x', 0, 0.475, 0.74], ['a', 3, 0.508, 0.467, 0.43], ['a', 5, 0.521, 0.929, 0.44], ['a', 6, 0.522, 0.928, 0.4], ['a', 7, 0.537, 0.913, 0.59],
      ['a', 1, 1, 0.475, 0.54], ['a', 2, 1, 0.475, 0.68], ['a', 3, 1.505, 0.47, 0.44], ['a', 5, 1.511, 0.464, 0.4], ['a', 6, 1.525, 0.45, 0.43],
      ['a', 7, 1.54, 0.435, 0.61], ['b', 'x', 2, 0.475, 0.78], ['a', 6, 2, 0.95, 0.62], ['a', 7, 2.014, 0.936, 0.63], ['a', 9, 2.028, 0.922, 0.77],
      ['a', 3, 2.501, 0.474, 0.61], ['a', 1, 3, 0.475, 0.54], ['a', 2, 3.014, 0.461, 0.55], ['a', 5, 3.028, 0.447, 0.58], ['a', 6, 3.042, 0.433, 0.58],
      ['a', 7, 3.056, 0.419, 0.68], ['a', 3, 3.512, 0.463, 0.61],
    ] },
  // Schubert, Erstarrung
  { id: 'frozen-triplets', name: 'Triplets with a tune on top', kind: 'arp', group: 'fast', bars: 1,
    fits: ['film.suspense', 'film.trailer', 'classical.romantic', 'hiphop.drill'], tags: ['schubert', 'erstarrung', 'melodic'],
    events: [
      ['b', 'x', 0, 1, 0.74], ['a', 1, 0.331, 0.386, 0.62], ['a', 2, 0.663, 0.387, 0.59], ['b', 'x', 1, 1, 0.69], ['a', 3, 1, 1.15, 0.57],
      ['a', 7, 1, 1.15, 0.7], ['a', 1, 1.336, 0.381, 0.63], ['a', 2, 1.661, 0.389, 0.61], ['b', 'x', 2, 1, 0.75], ['a', 4, 2, 1.15, 0.6],
      ['a', 8, 2, 1.15, 0.74], ['a', 1, 2.335, 0.382, 0.59], ['a', 2, 2.664, 0.386, 0.63], ['b', 'x', 3, 1, 0.71], ['a', 5, 3, 1, 0.57],
      ['a', 9, 3, 1, 0.7], ['a', 1, 3.343, 0.373, 0.63], ['a', 2, 3.676, 0.324, 0.62],
    ] },
  // Schubert, Täuschung
  { id: 'lilt', name: 'Dancing six-eight', kind: 'hands', group: 'classic', bars: 0.5,
    fits: ['pop.musical', 'rock.folk', 'film.fantasy', 'classical.romantic'], tags: ['schubert', 'täuschung', 'dance', 'triplets'],
    events: [
      ['b', 'x', 0, 0.317, 0.76], ['a', 5, 0, 0.633, 0.61], ['a', 8, 0, 0.633, 0.76], ['a', 1, 0.336, 0.314, 0.42], ['a', 2, 0.338, 0.312, 0.62],
      ['a', 2, 0.673, 0.31, 0.43], ['a', 3, 0.688, 0.295, 0.44], ['a', 5, 0.705, 0.279, 0.44], ['a', 8, 0.71, 0.273, 0.61], ['a', 3, 1, 0.633, 0.58],
      ['a', 4, 1.014, 0.619, 0.58], ['a', 5, 1.028, 0.605, 0.55], ['a', 8, 1.042, 0.591, 0.68], ['a', 5, 1.667, 0.317, 0.44],
      ['a', 8, 1.674, 0.309, 0.62],
    ] },
  // Schumann, Aus den hebräischen Gesängen (Mein Herz ist schwer)
  { id: 'there-and-back', name: 'There and back', kind: 'arp', group: 'broken', bars: 1,
    fits: ['classical.romantic', 'chill.lofi', 'pop.ballad', 'hiphop.melodic'], tags: ['schumann'],
    events: [
      ['b', 'x', 0, 4, 0.78], ['a', 1, 0.509, 0.566, 0.6], ['a', 2, 1, 0.575, 0.69], ['a', 3, 1.509, 0.566, 0.59], ['a', 4, 2, 0.575, 0.78],
      ['a', 3, 2.509, 0.566, 0.62], ['a', 2, 3, 0.575, 0.71], ['a', 1, 3.504, 0.496, 0.61],
    ] },
  // Franz, Die Lotosblume
  { id: 'wide-octaves', name: 'Wide arpeggio', kind: 'arp', group: 'fast', bars: 0.5,
    fits: ['film.emotional', 'classical.romantic', 'chill.ambient', 'house.melodic'], tags: ['franz', 'lotosblume'],
    events: [
      ['b', 'x', 0, 2, 0.78], ['a', 2, 0.254, 0.283, 0.63], ['a', 4, 0.498, 0.289, 0.62], ['a', 7, 0.752, 0.286, 0.6], ['a', 1, 1, 0.288, 0.68],
      ['a', 3, 1.255, 0.283, 0.6], ['a', 5, 1.511, 0.277, 0.63], ['a', 8, 1.75, 0.25, 0.62],
    ] },
  // Schumann, Ich will meine Seele tauchen
  { id: 'whisper', name: 'Whispering arpeggio', kind: 'arp', group: 'fast', bars: 0.5,
    fits: ['film.fantasy', 'classical.neoclassical', 'chill.ambient', 'retro.chillwave'], tags: ['schumann', 'soft'],
    events: [
      ['b', 'x', 0, 0.5, 0.78], ['a', 7, 0, 0.575, 0.74], ['a', 3, 0.124, 0.145, 0.63], ['a', 4, 0.243, 0.151, 0.59], ['a', 5, 0.376, 0.143, 0.59],
      ['a', 7, 0.496, 0.579, 0.6], ['b', 'x', 0.507, 1.493, 0.63], ['a', 3, 0.637, 0.132, 0.62], ['a', 4, 0.747, 0.147, 0.59],
      ['a', 5, 0.881, 0.138, 0.59], ['a', 1, 1, 0.144, 0.58], ['a', 6, 1, 0.575, 0.7], ['a', 3, 1.133, 0.136, 0.59], ['a', 4, 1.25, 0.144, 0.62],
      ['a', 5, 1.387, 0.132, 0.61], ['a', 1, 1.505, 0.139, 0.43], ['a', 6, 1.507, 0.493, 0.62], ['a', 3, 1.63, 0.139, 0.59],
      ['a', 4, 1.744, 0.15, 0.62], ['a', 5, 1.872, 0.128, 0.61],
    ] },
  // Hensel, Warum sind denn die Rosen so blass
  { id: 'rising-triplets', name: 'Rising triplets', kind: 'arp', group: 'fast', bars: 0.5,
    fits: ['classical.romantic', 'film.fantasy', 'rnb.gospel', 'hiphop.trap'], tags: ['hensel', 'rosen'],
    events: [
      ['b', 'x', 0, 1, 0.75], ['a', 8, 0, 0.767, 0.75], ['a', 1, 0.172, 0.186, 0.62], ['a', 2, 0.343, 0.182, 0.6], ['a', 3, 0.511, 0.181, 0.59],
      ['a', 4, 0.674, 0.185, 0.61], ['a', 6, 0.842, 0.183, 0.62], ['b', 'x', 1, 1, 0.72], ['a', 8, 1, 0.767, 0.68], ['a', 1, 1.178, 0.18, 0.61],
      ['a', 2, 1.343, 0.182, 0.61], ['a', 3, 1.51, 0.181, 0.62], ['a', 4, 1.674, 0.184, 0.63], ['a', 6, 1.843, 0.157, 0.59],
    ] },
  // Fauré, Hymne
  { id: 'tremor', name: 'Tremor', kind: 'arp', group: 'fast', bars: 0.5,
    fits: ['film.suspense', 'film.trailer', 'classical.romantic', 'techno.trance'], tags: ['fauré', 'hymne', 'tremolo'],
    events: [
      ['a', 8, 0, 0.192, 0.77], ['a', 6, 0, 0.383, 0.6], ['a', 7, 0.162, 0.196, 0.63], ['a', 5, 0.328, 0.389, 0.41], ['a', 8, 0.345, 0.18, 0.59],
      ['a', 7, 0.512, 0.18, 0.63], ['a', 4, 0.664, 0.386, 0.4], ['a', 8, 0.679, 0.18, 0.6], ['a', 7, 0.836, 0.189, 0.61], ['a', 8, 1, 0.192, 0.68],
      ['a', 3, 1, 0.383, 0.55], ['a', 7, 1.169, 0.189, 0.6], ['a', 8, 1.327, 0.198, 0.59], ['a', 1, 1.328, 0.388, 0.43], ['a', 7, 1.502, 0.189, 0.63],
      ['a', 8, 1.674, 0.184, 0.61], ['b', 'x', 1.674, 0.326, 0.6], ['a', 7, 1.839, 0.161, 0.63],
    ] },
  // Fauré, Chanson d’amour
  { id: 'fifth-answer', name: 'Bass and answer', kind: 'hands', group: 'ballad', bars: 1,
    fits: ['pop.ballad', 'rnb.contemporary', 'chill.downtempo', 'film.emotional'], tags: ['fauré', 'chanson', 'd’amour'],
    events: [
      ['b', 'x', 0, 2, 0.77], ['a', 1, 0.512, 0.563, 0.62], ['a', 2, 1, 0.575, 0.71], ['a', 4, 1.494, 0.581, 0.62], ['a', 3, 1.509, 0.566, 0.4],
      ['b', '5', 2, 2, 0.77], ['a', 1, 2.502, 0.573, 0.61], ['a', 2, 3, 0.575, 0.69], ['a', 4, 3.494, 0.506, 0.59], ['a', 3, 3.503, 0.497, 0.4],
    ] },
  // Mendelssohn, Allnächtlich im Traume seh’ ich dich, MWV K 78
  { id: 'three-octaves', name: 'Climb through three octaves', kind: 'arp', group: 'fast', bars: 1,
    fits: ['classical.romantic', 'techno.trance', 'film.trailer', 'retro.synthwave'], tags: ['mendelssohn'],
    events: [
      ['a', 3, 0, 0.288, 0.75], ['b', 'x', 0, 4, 0.75], ['a', 1, 0, 4, 0.61], ['a', 4, 0.256, 0.282, 0.59], ['a', 5, 0.494, 0.293, 0.59],
      ['a', 4, 0.76, 0.278, 0.63], ['a', 5, 1, 0.288, 0.68], ['a', 6, 1.258, 0.279, 0.6], ['a', 5, 1.501, 0.286, 0.63], ['a', 6, 1.759, 0.279, 0.59],
      ['a', 7, 2, 0.288, 0.78], ['a', 6, 2.247, 0.29, 0.62], ['a', 7, 2.502, 0.286, 0.59], ['a', 8, 2.746, 0.291, 0.62], ['a', 7, 3, 0.288, 0.71],
      ['a', 8, 3.248, 0.29, 0.63], ['a', 9, 3.509, 0.278, 0.6], ['a', 8, 3.752, 0.248, 0.6],
    ] },
  // Brahms, Junge Lieder I
  { id: 'alternating-hands', name: 'Alternating hands', kind: 'hands', group: 'groove', bars: 1,
    fits: ['classical.romantic', 'house.piano', 'rock.poprock', 'film.trailer'], tags: ['brahms', 'junge', 'lieder'],
    events: [
      ['b', 'x', 0, 4, 0.75], ['a', 6, 0.257, 0.568, 0.61], ['a', 5, 0.261, 0.564, 0.44], ['a', 4, 0.51, 0.565, 0.63], ['a', 5, 0.759, 0.566, 0.43],
      ['a', 6, 0.762, 0.563, 0.62], ['a', 5, 1, 0.575, 0.55], ['a', 7, 1, 1.15, 0.71], ['a', 6, 1.246, 0.579, 0.63], ['a', 5, 1.249, 0.576, 0.44],
      ['a', 3, 1.506, 0.569, 0.63], ['a', 5, 1.752, 0.573, 0.43], ['a', 6, 1.76, 0.565, 0.59], ['a', 4, 2, 0.575, 0.61], ['a', 8, 2, 2, 0.74],
      ['a', 5, 2.243, 0.582, 0.42], ['a', 6, 2.259, 0.566, 0.62], ['a', 2, 2.51, 0.565, 0.63], ['a', 6, 2.754, 0.571, 0.61],
      ['a', 5, 2.759, 0.566, 0.41], ['a', 3, 3, 0.575, 0.69], ['a', 6, 3.253, 0.572, 0.6], ['a', 5, 3.254, 0.571, 0.43], ['a', 1, 3.503, 0.497, 0.6],
      ['a', 6, 3.749, 0.251, 0.6], ['a', 5, 3.757, 0.243, 0.43],
    ] },
  // Mendelssohn, Herbstlied, MWV J 11
  { id: 'double-triplets', name: 'Triplets with a double note', kind: 'arp', group: 'broken', bars: 0.5,
    fits: ['pop.ballad', 'rnb.motown', 'jazz.blues', 'classical.romantic'], tags: ['mendelssohn', 'herbstlied'],
    events: [
      ['b', 'x', 0, 2, 0.75], ['a', 1, 0, 0.767, 0.77], ['a', 2, 0.344, 0.373, 0.62], ['a', 3, 0.667, 0.383, 0.6], ['a', 4, 1, 0.383, 0.55],
      ['a', 5, 1, 0.383, 0.68], ['a', 3, 1.329, 0.387, 0.59], ['a', 5, 1.662, 0.338, 0.62], ['a', 4, 1.669, 0.331, 0.41],
    ] },
  // Franz, O säh ich auf der Haide dort
  { id: 'triplets-to-chord', name: 'Triplets into a chord', kind: 'hands', group: 'ballad', bars: 1,
    fits: ['rnb.gospel', 'classical.romantic', 'jazz.ballad', 'film.emotional'], tags: ['franz'],
    events: [
      ['a', 5, 0, 0.383, 0.76], ['b', 'x', 0, 3, 0.76], ['a', 4, 0.328, 0.388, 0.63], ['a', 3, 0.665, 0.385, 0.6], ['a', 5, 1, 0.383, 0.68],
      ['a', 1, 1, 1.15, 0.55], ['a', 4, 1.335, 0.382, 0.59], ['a', 3, 1.672, 0.378, 0.61], ['a', 2, 2, 1.15, 0.63], ['a', 6, 2, 1.15, 0.77],
      ['b', 'x', 3, 1, 0.7], ['a', 3, 3, 1, 0.58], ['a', 4, 3.014, 0.986, 0.57], ['a', 5, 3.028, 0.972, 0.68],
    ] },
  // Brahms, Mein wundes Herz
  { id: 'leaping-tune', name: 'Leaping tune', kind: 'hands', group: 'ballad', bars: 1,
    fits: ['pop.musical', 'classical.romantic', 'film.emotional', 'pop.jpop'], tags: ['brahms', 'melodic'],
    events: [
      ['a', 3, 0, 0.575, 0.78], ['a', 4, 0.511, 0.564, 0.62], ['a', 7, 1, 0.575, 0.7], ['a', 2, 1, 1.15, 0.55], ['a', 6, 1.504, 0.571, 0.62],
      ['a', 3, 2, 0.575, 0.74], ['a', 1, 2, 1.15, 0.64], ['a', 5, 2.507, 0.568, 0.61], ['a', 7, 3, 0.575, 0.72], ['b', 'x', 3, 1, 0.69],
      ['a', 6, 3.494, 0.506, 0.62],
    ] },
];
