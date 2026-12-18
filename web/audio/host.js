// The interface between the app and whatever plays it. Two implementations share it: the plugin
// (plugin-host.js, notes played by C++) and a plain browser (web-host.js, WebAudio).
//
//   isPlugin                                      true inside the plugin
//   init()                                        → { state, playback }: saved song JSON or null
//   audition(notes, { dur, quiet })               one chord, cuts the previous audition
//   auditionSequence(steps, tempo)                a short sequence; steps = [{ notes, beats }]
//   stopAudition()
//   play(events, { tempo, loop, onStep, onEnd })  events = [{ notes, startBeat, beats }]
//   stop(), setTempo(bpm)
//   setPlayback({ mode, section, follow, repeat, piano })
//                                                 what to play along with the host's transport, and how
//   saveState(json, sequence)                     sequence = compileSequence(song)
//   saveFile(name, text)                          → true when the file was written
//   dragMidi(section | null)                      starts a native drag of a section or the whole song
//   getPref(key), setPref(key, value)             per computer, not per song
//   onTransport(fn), onStateLoaded(fn)

import { createWebHost } from './web-host.js';
import { createPluginHost, insidePlugin } from './plugin-host.js';

export function createHost() {
  return insidePlugin() ? createPluginHost() : createWebHost();
}
