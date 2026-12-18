// The interface between the app and whatever plays it. Two implementations share it: the plugin
// (plugin-host.js, notes played by C++) and a plain browser (web-host.js, WebAudio).
//
//   isPlugin                                      true inside the plugin
//   init()                                        → { state, playback, isLastSong }: saved song JSON or null; isLastSong =
//                                                 not from this project but the one edited last;
//                                                 userPatterns: [{ name, text }], the user's JSON files
//   audition(pitches, { dur, quiet })             one chord, cuts the previous audition
//   auditionNotes(notes, tempo)                   a short passage; notes = [{ start, beats, note, velocity }]
//   stopAudition()
//   play(notes, { tempo, loop, beats, onBeat, onEnd })  beats = length of the passage
//   stop(), setTempo(bpm)
//   setPlayback({ mode, section, follow, repeat, piano })
//                                                 what to play along with the host's transport, and how
//   saveState(json, sequence)                     sequence = compileSequence(song)
//   saveFile(name, text)                          → true when the file was written
//   dragMidi(section | null)                      starts a native drag of a section or the whole song
//   openPatternsFolder()                          plugin only: where those files are kept
//   getPref(key), setPref(key, value)             per computer, not per song
//   onTransport(fn), onStateLoaded(fn)

import { createWebHost } from './web-host.js';
import { createPluginHost, insidePlugin } from './plugin-host.js';

export function createHost() {
  return insidePlugin() ? createPluginHost() : createWebHost();
}
