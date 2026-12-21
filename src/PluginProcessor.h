#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
#include <bitset>
#include "Piano.h"
#include "RealtimeHandoff.h"
#include "Sequence.h"
#include "Song.h"

class BullfinchProcessor : public juce::AudioProcessor,
                           public juce::ChangeBroadcaster    // sent when the host loads a state
{
public:
    BullfinchProcessor();

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override {}
    void reset() override;
    bool isBusesLayoutSupported (const BusesLayout&) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "Bullfinch"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    double getTailLengthSeconds() const override { return 2.0; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

    //==============================================================================
    // Message thread.
    SavedState getSavedState() const;
    /** edited = false when the window only opened the song that the host already has. */
    void setSong (const juce::String& json, const juce::var& sequence, bool edited = true);
    void setPlayback (Playback);
    /** The same, chosen in the window: the host learns that its project has changed. */
    void choosePlayback (Playback);
    void setEditorSize (int width, int height);

    /** The song edited last on this computer, offered by an instance that has no saved state yet. */
    juce::String readLastSong() const { return settingsFolder.getChildFile ("last-song.json").loadFileAsString(); }
    /** JSON files with the user's own playing patterns; they are never part of the plugin itself. */
    juce::File getPatternsFolder() const { return settingsFolder.getChildFile ("patterns"); }
    void setSettingsFolder (juce::File folder) { settingsFolder = std::move (folder); }

    /** Plays notes on the built-in piano only, never as MIDI. An empty sequence stops the sound. */
    void audition (Sequence, double bpm);

    /** Plays a sequence without the host's transport, on the piano and as MIDI. */
    void startPreview (Sequence, double bpm, bool loop, int id);
    void stopPreview();
    void setPreviewTempo (double bpm) { previewBpm = playableTempo (bpm); }

    struct Position
    {
        bool hostPlaying = false, previewPlaying = false;
        double hostBpm = 0;        // 0 when there is no host transport
        double songBeat = -1;      // position in the song while following the host
        double previewBeat = 0;
        int previewId = 0;
    };
    Position getPosition() const;

private:
    enum Source { followSource, previewSource, auditionSource, keyboardSource };
    using PianoEvent = Piano::Event;
    struct NoteSink;

    struct Preview { Sequence sequence; bool loop = false; int id = 0, request = 0; };    // id is the window's own name for it
    struct Audition { Sequence sequence; double bpm = 120; int id = 0; };

    struct Transport { bool playing = false, looping = false; double bpm = 0, beat = 0, loopStart = 0, loopEnd = 0; };
    Transport readTransport() const;
    void processFollow (const Transport&, juce::MidiBuffer&, int numSamples);
    void processPreview (const Transport&, juce::MidiBuffer&, int numSamples);
    void processAudition (juce::MidiBuffer& unused, int numSamples);
    /** Notes played on this track sound on the piano or, with the piano off, are passed on as MIDI. */
    void processKeyboard (const juce::MidiBuffer&, int numSamples);
    /** Ends the keys and pedals passed on as MIDI when the piano is turned back on. */
    void endPassedOn();
    void queue (PianoEvent);

    static double playableTempo (double bpm) { return std::isfinite (bpm) ? juce::jlimit (20.0, 999.0, bpm) : 120.0; }

    juce::File settingsFolder;
    mutable juce::CriticalSection stateLock;
    SavedState state;

    RealtimeHandoff<Sequence> songHandoff;
    RealtimeHandoff<Preview> previewHandoff;
    RealtimeHandoff<Audition> auditionHandoff;
    int lastPreviewRequest = 0, lastAuditionRequest = 0;

    std::atomic<bool> follow { true }, wholeSong { false }, repeatSong { true }, pianoOn { true };
    std::atomic<int> followedSection { 0 };
    std::atomic<double> previewBpm { 100 };

    // Audio thread.
    Piano piano;
    SequencePlayer followPlayer, previewPlayer, auditionPlayer;
    std::array<PianoEvent, 512> pianoEvents;
    int numPianoEvents = 0;
    int playingPreview = 0, playingAudition = 0;
    int playingPreviewId = 0;
    double previewBeat = 0, auditionBeat = 0;
    bool previewRunning = false;
    bool pedalDown = false;
    std::bitset<128> heldByPedal;
    juce::MidiBuffer keyboardOut;
    std::bitset<16 * 128> passedOn;
    std::bitset<16> pedalPassedOn;

    std::atomic<bool> uiHostPlaying { false }, uiPreviewPlaying { false };
    std::atomic<double> uiHostBpm { 0 }, uiSongBeat { -1 }, uiPreviewBeat { 0 };
    std::atomic<int> uiPreviewId { 0 };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (BullfinchProcessor)
};
