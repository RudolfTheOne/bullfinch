#pragma once

#include <juce_audio_basics/juce_audio_basics.h>
#include "Instrument.h"
#include "Keyboard.h"
#include "Sequence.h"

/** What to play along with the host's transport. */
struct Playback
{
    enum class Mode { section, song };

    Mode mode = Mode::section;
    int section = 0;
    bool follow = true;
    bool waiting = false; // follow is off only until somebody works in this instance
    bool repeatSong = true;
    bool piano = true;    // the built-in sound; off: the song is sent as MIDI only, auditions still sound
    Sound sound = Sound::piano;

    bool operator== (const Playback&) const = default;

    static Playback fromVar (const juce::var&);
    juce::var toVar() const;
};

/**
 * Everything saved with the host's project. The song itself is opaque JSON owned by the web interface;
 * the compiled sequence is stored next to it, so the plugin plays without opening its window.
 */
struct SavedState
{
    static constexpr int formatVersion = 1;

    juce::String song;
    juce::var sequence;
    juce::var keyboard;   // see keyboardFromVar; void in projects from before the keyboard assistant
    Playback playback;
    int editorWidth = 1280, editorHeight = 820;

    juce::String toJson() const;
    static std::optional<SavedState> fromJson (const juce::String&);
};

/** Reads { notes: [[start, beats, note, velocity]], sections: [{ name, start, beats }] }. */
Sequence sequenceFromVar (const juce::var&);

/**
 * Reads { mode: 'assist' | 'plain', split, sections: [{ left: [12][7][notes], snap: [12], tonic }],
 * spans: [{ start, beats, velocity, variants: [7][notes] }], target: [7][notes] | null }.
 */
KeyboardMap keyboardFromVar (const juce::var&);

/** Writes one section (or the whole song for index -1) as a MIDI file named after it. */
juce::File writeMidiFile (const juce::var& sequence, int section, const juce::File& folder);
