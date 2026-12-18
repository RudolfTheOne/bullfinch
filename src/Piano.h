#pragma once

#include <juce_dsp/juce_dsp.h>
#include <array>
#include <memory>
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
    void noteOn (int source, int note, float velocity, int delaySamples);
    void noteOff (int source, int note);

    /** Adds nothing to what is in the buffer: the range is overwritten. */
    void render (juce::AudioBuffer<float>&, int startSample, int numSamples);

private:
    struct Waves;
    struct Voice;
    static constexpr int maxVoices = 48;

    void renderChunk (float* left, float* right, int numSamples);
    void buildRoom();

    std::unique_ptr<juce::SharedResourcePointer<Waves>> waves;
    std::vector<Voice> voices;
    juce::AudioBuffer<float> bus, room;
    juce::dsp::Convolution convolution;
    juce::Random random;
    double sampleRate = 44100;
    float limiterGainDb = 0;
    juce::uint64 strikeCount = 0;
};
