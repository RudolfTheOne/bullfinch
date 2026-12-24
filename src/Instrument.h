#pragma once

#include <juce_dsp/juce_dsp.h>
#include <array>
#include <memory>
#include <span>
#include <vector>

enum class Sound { piano, warmKeys };

/**
 * The two built-in sounds: recorded notes, played back a little faster or slower; the C++ twin of
 * web/audio/instrument.js. The recordings are in web/sounds, made by scripts/make-sounds.mjs.
 *
 * Every third key is recorded, the piano softly and loudly. A note takes the nearest key and mixes the two by how
 * hard it is struck; a low-pass and a damper finish it. Each sound has its own bus with a room, a limiter and, for
 * the warm keys, a chorus, so notes of one ring on undisturbed after the other has been chosen.
 *
 * The recordings are shared by all instances of the plugin and decoded on threads of their own when first needed.
 */
class Instrument
{
public:
    Instrument();
    ~Instrument();

    void prepare (double sampleRate, int maxBlockSize);
    void reset();

    /** Starts decoding a sound, if nobody has yet. Any thread but the audio thread. */
    void load (Sound);
    bool isLoaded (Sound) const;
    /** For rendering offline, where the first note must already sound right. Returns false after ten seconds. */
    bool waitUntilLoaded (Sound);

    /** Notes with different sources are released independently, even on the same key. */
    struct Event { int sample, source, note; float velocity; int delay; bool on; };

    /**
     * Overwrites the buffer. Events are sorted by sample. New notes play with the given sound; while it is still being
     * decoded, with the other one if that is there.
     */
    void render (juce::AudioBuffer<float>&, std::span<const Event>, Sound);

    static constexpr double tailSeconds = 3.0;

private:
    struct Recording;
    struct Recordings;
    struct Library;
    struct Voice;
    struct Bus;
    static constexpr int maxVoices = 48, mostHeld = 40, numSounds = 2;

    void noteOn (const Event&, size_t sound);
    void noteOff (const Event&);
    void renderVoices (int start, int numSamples);

    std::unique_ptr<juce::SharedResourcePointer<Library>> library;
    std::vector<Voice> voices;
    std::array<std::unique_ptr<Bus>, numSounds> buses;
    juce::AudioBuffer<float> mix;
    double sampleRate = 44100;
    int blockSize = 0;
    juce::uint64 strikeCount = 0;
};
