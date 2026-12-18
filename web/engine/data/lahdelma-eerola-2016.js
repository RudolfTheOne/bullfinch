// Mean ratings per chord type (scale 1–7), N = 410 listeners, piano, close position, root near C4/C5.
// Lahdelma, I. & Eerola, T. (2016). Mild dissonance preferred over consonance in single chord
// perception. i-Perception 7(3). https://pmc.ncbi.nlm.nih.gov/articles/PMC4934671/
// Raw data: Harvard Dataverse https://doi.org/10.7910/DVN/GE5PPL (chord_data.csv, 12 300 rows).
// Means computed from the raw data; they reproduce the paper's figures (major valence 5.56, M9
// preference 4.74). Only chord types the engine can name are mapped (q).
export const LAHDELMA_EEROLA_2016 = [
  { type: 'Major',   q: 'maj',   valence: 5.56, tension: 2.65 },
  { type: 'M9',      q: 'maj9',  valence: 4.84, tension: 3.60 },
  { type: 'Add6',    q: '6',     valence: 4.64, tension: 3.52 },
  { type: 'Dom9',    q: '9',     valence: 4.53, tension: 4.45 },
  { type: 'm7',      q: 'm7',    valence: 4.28, tension: 3.57 },
  { type: 'm9',      q: 'm9',    valence: 3.97, tension: 4.05 },
  { type: 'Dom7#11', q: '7s11',  valence: 3.42, tension: 5.51 },
  { type: 'Minor',   q: 'min',   valence: 3.28, tension: 3.66 },
  // Not mappable to a single chord symbol: Pentatonic 4.63, Hexachord 3.91, Neapolitan pentachord 2.63.
];
