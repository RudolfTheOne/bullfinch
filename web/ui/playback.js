// Playing the section or the song, by itself or along with the host.

import { beatInPass, notesOf, timeline } from '../engine/song.js';
import { S, following, host } from './state.js';
import { render, renderHeader, renderLive, renderMain } from './view.js';

/** Position reported by the plugin while it follows the host: { playing, bpm, beat }, beat in song time. */
export function onTransport(tr) {
  const was = S.transport;
  S.transport = tr;
  if (was?.playing !== tr.playing || was?.bpm !== tr.bpm) renderHeader();
  if (S.waiting && !!was?.playing !== !!tr.playing && !S.pointerBusy) renderMain();   // the status line says why it is silent
  if ((was?.beat == null) !== (tr.beat == null) && !S.pointerBusy && !S.playing) renderMain();
  if (S.play) return;
  const i = following() && tr.beat != null ? S.timeline.findIndex(e => tr.beat >= e.startBeat && tr.beat < e.startBeat + e.beats) : -1;
  const e = S.timeline[i];
  if (!e) { if (S.playing) { S.playing = null; S.playBeat = null; S.playStep = -1; if (!S.pointerBusy) render(); } return; }
  const stepChanged = S.playStep !== i;
  S.playStep = i;
  const editing = S.sel || S.ghostsOpen || S.pointerBusy;
  const turned = e.si !== S.si && S.playMode === 'song' && !editing;
  if (turned) S.si = e.si;
  if (e.si === S.si) {
    S.playing = { part: e.part, idx: e.idx, pass: e.pass };
    S.playBeat = beatInPass(S.song, e) + tr.beat - e.startBeat;
  } else { S.playing = null; S.playBeat = null; }
  // Between two chords only the playhead moves, so it runs smoothly also while a chord is selected.
  if (turned) render();
  else if (!S.pointerBusy) renderLive(stepChanged);
}

export function playSection() {
  S.playMode = 'section';
  if (following()) { render(); return; }
  const tl = timeline(S.song, { mode: 'section', sectionIdx: S.si });
  startPlay(tl.events, true, 'section');
}

export function playSongFromHere() {
  S.playMode = 'song';
  if (following()) { render(); return; }
  let startPart = 'body', startIdx = 0;
  if (S.sel) { startPart = S.sel.part; startIdx = S.sel.idx; }
  const tl = timeline(S.song, { mode: 'song', sectionIdx: S.si, startPart, startIdx });
  startPlay(tl.events, S.repeat, 'song');
}

function startPlay(events, loop, mode) {
  if (!events.length) return;
  S.play = { mode, events };
  S.ghostsOpen = false;
  const first = events[0].startBeat, last = events[events.length - 1];
  const notes = notesOf(S.song, events).map(n => ({ ...n, start: n.start - first }));
  host.play(notes, {
    tempo: S.song.tempo, loop, beats: last.startBeat + last.beats - first,
    onBeat: beat => {
      if (!S.play || S.pointerBusy) return;   // nothing changes under a drag; the next report catches up
      const at = beat + first, i = events.findIndex(e => at >= e.startBeat && at < e.startBeat + e.beats), e = events[i];
      const stepChanged = S.playStep !== i;
      S.playStep = i;
      if (!e) { S.playBeat = null; return; }
      if (e.si !== S.si) { S.si = e.si; S.sel = null; }
      S.playBeat = beatInPass(S.song, e) + at - e.startBeat;
      S.playing = { part: e.part, idx: e.idx, pass: e.pass };
      renderLive(stepChanged);
    },
    onEnd: () => { S.play = null; S.playing = null; S.playBeat = null; render(); },
  });
  render();
}

export function stopIfPlaying() { if (S.play) { host.stop(); S.play = null; S.playing = null; S.playBeat = null; } }

export function stopPlay() { host.stop(); S.play = null; S.playing = null; S.playBeat = null; render(); }
