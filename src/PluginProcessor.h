#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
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
    struct AuditionStep { ChordEvent chord; double startSeconds = 0, seconds = 0; };

    SavedState getSavedState() const;
    void setSong (const juce::String& json, const juce::var& sequence);
    void setPlayback (Playback);
    void setEditorSize (int width, int height);

    /** Plays chords on the built-in piano only, never as MIDI. An empty list stops the sound. */
    void audition (const std::vector<AuditionStep>&, float velocity);

    /** Plays a sequence without the host's transport, on the piano and as MIDI. */
    void startPreview (Sequence, double bpm, bool loop, int id);
    void stopPreview();
    void setPreviewTempo (double bpm) { previewBpm = bpm; }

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
    enum Source { followSource, previewSource, auditionSource };
    struct PianoEvent { int sample, source, note; float velocity; int delay; bool on; };
    struct ChordSink;

    struct Preview { Sequence sequence; bool loop = false; int id = 0; };
    struct Audition { static constexpr int maxSteps = 16; std::array<AuditionStep, maxSteps> steps; int numSteps = 0; float velocity = 0; int id = 0; };

    struct Transport { bool playing = false, looping = false; double bpm = 0, beat = 0, loopStart = 0, loopEnd = 0; };
    Transport readTransport() const;
    void processFollow (const Transport&, juce::MidiBuffer&, int numSamples);
    void processPreview (const Transport&, juce::MidiBuffer&, int numSamples);
    void processAudition (int numSamples);
    void releaseAudition (int sample);
    void queue (PianoEvent);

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
    SequencePlayer followPlayer, previewPlayer;
    std::array<PianoEvent, 512> pianoEvents;
    int numPianoEvents = 0;
    int playingPreview = 0, playingAudition = 0, auditionStep = -1;
    double previewBeat = 0, auditionTime = 0;
    bool previewRunning = false;
    ChordEvent auditionChord;

    std::atomic<bool> uiHostPlaying { false }, uiPreviewPlaying { false };
    std::atomic<double> uiHostBpm { 0 }, uiSongBeat { -1 }, uiPreviewBeat { 0 };
    std::atomic<int> uiPreviewId { 0 };

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (BullfinchProcessor)
};
