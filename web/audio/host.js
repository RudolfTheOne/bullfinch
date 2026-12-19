// The interface between the app and whatever plays it. Two implementations share it: the plugin
// (plugin-host.js, notes played by C++) and a plain browser (web-host.js, WebAudio).
//
//   isPlugin                                      true inside the plugin
//   init()                                        → { state, playback, isNew, isLastSong }: saved song JSON or null;
//                                                 isNew = no song saved in this project yet; isLastSong =
//                                                 not from this project but the one edited last;
//                                                 userPatterns: [{ name, text }], the user's JSON files;
//                                                 update: what onUpdate reports
//   audition(pitches, { dur, quiet })             one chord, cuts the previous audition
//   auditionNotes(notes, tempo)                   a short passage; notes = [{ start, beats, note, velocity }]
//   stopAudition()
//   play(notes, { tempo, loop, beats, onBeat, onEnd })  beats = length of the passage
//   stop(), setTempo(bpm)
//   setPlayback({ mode, section, follow, waiting, repeat, piano })
//                                                 what to play along with the host's transport, and how;
//                                                 waiting = follow is off only until the first edit
//   saveState(json, sequence, edited)             sequence = compileSequence(song); edited = false when the song
//                                                 was only opened
//   saveFile(name, text)                          → true when the file was written
//   dragMidi(section | null)                      starts a native drag of a section or the whole song
//   openPatternsFolder()                          plugin only: where those files are kept
//   checkForUpdates(), installUpdate()            plugin only: each runs only when called from a click
//   openReleases()                                plugin only: the download page in the browser
//   getPref(key), setPref(key, value)             per computer, not per song
//   onTransport(fn), onStateLoaded(fn)
//   onUpdate(fn)                                  { stage, version, latest, notes, problem, progress, canInstall },
//                                                 see Updater.h

import { createWebHost } from './web-host.js';
import { createPluginHost, insidePlugin } from './plugin-host.js';

export function createHost() {
  return insidePlugin() ? createPluginHost() : createWebHost();
}
