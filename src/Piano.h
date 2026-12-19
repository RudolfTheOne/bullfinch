#pragma once

#include <juce_dsp/juce_dsp.h>
#include <array>
#include <memory>
#include <span>
#include <vector>

/**
 * A small synthesised piano; the C++ twin of web/audio/piano.js.
 *
 * Each note has three bands of partials (1–2, 3–7, 8 and up), read from wavetables with the string's
 * inharmonicity baked in. Every band has its own two-stage decay, so higher partials fade faster, and
 * the lower bands are doubled by slightly detuned strings. Hammer noise, a velocity-dependent low-pass,
 * a damper, a procedural room and a limiter complete the sound.
 */
class Piano
{
public:
    Piano();
    ~Piano();

    void prepare (double sampleRate, int maxBlockSize);
    void reset();

    /** Notes with different sources are released independently, even on the same key. */
    struct Event { int sample, source, note; float velocity; int delay; bool on; };

    /** Overwrites the buffer. Events are sorted by sample. */
    void render (juce::AudioBuffer<float>&, std::span<const Event>);

private:
    struct Waves;
    struct Voice;
    static constexpr int maxVoices = 48, mostHeld = 40;

    void noteOn (const Event&);
    void noteOff (const Event&);
    void renderVoices (int start, int numSamples);
    void addRoomAndLimit (int numSamples);
    void buildRoom();

    std::unique_ptr<juce::SharedResourcePointer<Waves>> waves;
    std::vector<Voice> voices;
    juce::AudioBuffer<float> bus, room;
    juce::dsp::Convolution convolution;
    juce::Random random;
    double sampleRate = 44100, roomRate = 0;
    float limiterGainDb = 0, limiterAttack = 0, limiterRelease = 0;
    int tailLeft = 0;    // samples until the room is silent; nothing is computed after that
    juce::uint64 strikeCount = 0;
};
