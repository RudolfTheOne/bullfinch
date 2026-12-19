#include "Piano.h"

namespace
{
constexpr int lowestNote = 21, highestNote = 108, numBands = 3;
constexpr std::array<int, numBands> tableSize { 2048, 4096, 8192 };
constexpr double highestPartialHz = 14000;
constexpr float outputGain = 0.85f, roomSend = 0.18f;
constexpr double roomSeconds = 1.9;

double frequencyOf (int note) { return 440.0 * std::exp2 ((note - 69) / 12.0); }

double inharmonicityOf (int note)
{
    return 0.0006 - 0.0004 * juce::jlimit (0.0, 1.0, (note - 28) / 56.0);
}

double partialAmplitude (int n, double f, int note)
{
    constexpr double hammerPosition = 1.0 / 7.7;
    const double comb = 0.25 + 0.75 * std::abs (std::sin (juce::MathConstants<double>::pi * n * hammerPosition));
    const double tilt = 0.8 + 0.45 * juce::jlimit (0.0, 1.0, (note - 28) / 60.0);
    const double hz = n * f;
    double a = comb / std::pow (n, tilt) / (1.0 + std::pow (hz / 7000.0, 2.0));
    return hz < 120.0 ? a * std::pow (hz / 120.0, 0.7) : a;
}

float softClip (float x)
{
    constexpr float knee = 0.8f, headroom = 0.18f;
    const float a = std::abs (x);
    return a <= knee ? x : std::copysign (knee + headroom * std::tanh ((a - knee) / headroom), x);
}
}

//==============================================================================
/** Wavetables for every key, shared by all instances of the plugin. */
struct Piano::Waves
{
    struct Band
    {
        std::vector<float> table;
        double frequency = 0;    // at which the table is read; 0 = no partials in this band
    };

    std::array<std::array<Band, numBands>, highestNote - lowestNote + 1> keys;

    Waves()
    {
        std::vector<float> sine ((size_t) tableSize.back());
        for (size_t i = 0; i < sine.size(); ++i)
            sine[i] = (float) std::sin (juce::MathConstants<double>::twoPi * (double) i / (double) sine.size());

        for (int note = lowestNote; note <= highestNote; ++note)
            build (note, keys[(size_t) (note - lowestNote)], sine);
    }

    static void build (int note, std::array<Band, numBands>& bands, const std::vector<float>& sine)
    {
        struct Partial { double ratio, amplitude; };
        constexpr std::array<std::pair<int, int>, numBands> limits { { { 1, 2 }, { 3, 7 }, { 8, 72 } } };

        const double f = frequencyOf (note), b = inharmonicityOf (note), stretch = std::sqrt (1.0 + b);
        std::array<std::vector<Partial>, numBands> partials;
        double energy = 0;

        for (size_t band = 0; band < numBands; ++band)
        {
            for (int n = limits[band].first; n <= limits[band].second; ++n)
            {
                const double ratio = n * std::sqrt (1.0 + b * n * n) / stretch;
                if (ratio * f > highestPartialHz)
                    break;

                const double a = partialAmplitude (n, f, note);
                partials[band].push_back ({ ratio, a });
                energy += a * a;
            }
        }

        for (size_t band = 0; band < numBands; ++band)
        {
            if (partials[band].empty())
                continue;

            // Stretched partials are not harmonics of f. Reading the table at f / k and putting each one on
            // the nearest k-th harmonic keeps the error below f / 2k.
            const int k = band == 0 ? 1 : juce::jlimit (1, 16, (int) (320.0 / partials[band].back().ratio));
            auto& table = bands[band].table;
            const int size = tableSize[band], stride = tableSize.back() / size;
            table.assign ((size_t) size + 1, 0.0f);
            int previous = 0;

            for (const auto& p : partials[band])
            {
                const int harmonic = std::max (previous + 1, juce::roundToInt (p.ratio * k));
                previous = harmonic;
                const auto gain = (float) (p.amplitude / std::sqrt (energy));

                for (int i = 0; i < size; ++i)
                    table[(size_t) i] += gain * sine[(size_t) ((harmonic * i * stride) & (tableSize.back() - 1))];
            }

            table[(size_t) size] = table[0];
            bands[band].frequency = f * stretch / k;
        }
    }
};

//==============================================================================
struct Piano::Voice
{
    struct String { double position = 0, step = 0; };

    struct Band
    {
        const float* table = nullptr;
        int size = 0, numStrings = 0;
        std::array<String, 3> strings;
        float gain = 0, attackStep = 0, peak = 0, sustain = 0, decay1 = 0, decay2 = 0;
        int attackLeft = 0, decay1Left = 0;

        float next()
        {
            if (attackLeft > 0)        { gain += attackStep; --attackLeft; }
            else if (decay1Left > 0)   { gain += (sustain - gain) * decay1; --decay1Left; }
            else                       { gain -= gain * decay2; }

            float sum = 0;
            for (int s = 0; s < numStrings; ++s)
            {
                auto& str = strings[(size_t) s];
                const auto index = (int) str.position;
                const auto frac = (float) (str.position - index);
                sum += table[index] + frac * (table[index + 1] - table[index]);
                str.position += str.step;
                if (str.position >= size)
                    str.position -= size;
            }
            return sum * gain;
        }
    };

    struct Filter
    {
        float b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;

        float next (float x)
        {
            const float y = b0 * x + z1;
            z1 = b1 * x - a1 * y + z2;
            z2 = b2 * x - a2 * y;
            return y;
        }
    };

    bool active = false, releasing = false;
    int source = 0, note = 0, delay = 0, samplesLeft = 0;
    juce::uint64 order = 0;
    std::array<Band, numBands> bands;
    Filter tone, hammer;
    float hammerGain = 0, hammerDecay = 0, damper = 1, damperDecay = 0, left = 0, right = 0;
    double damperSeconds = 0.03;

    void release (double seconds, double rate)
    {
        releasing = true;
        damperDecay = std::max (damperDecay, (float) (1.0 - std::exp (-1.0 / (seconds * rate))));
    }
};

//==============================================================================
Piano::Piano() : voices ((size_t) maxVoices) {}
Piano::~Piano() = default;

void Piano::prepare (double newSampleRate, int maxBlockSize)
{
    if (waves == nullptr)
        waves = std::make_unique<juce::SharedResourcePointer<Waves>>();

    sampleRate = newSampleRate;
    bus.setSize (2, std::max (1, maxBlockSize));
    room.setSize (2, std::max (1, maxBlockSize));
    limiterAttack = (float) (1 - std::exp (-1 / (0.002 * sampleRate)));
    limiterRelease = (float) (1 - std::exp (-1 / (0.18 * sampleRate)));

    // Loaded before prepare(), the room is there from the first block, which matters when a host renders offline.
    if (! juce::exactlyEqual (roomRate, sampleRate))
    {
        buildRoom();
        roomRate = sampleRate;
    }

    convolution.prepare ({ sampleRate, (juce::uint32) bus.getNumSamples(), 2 });
    reset();
}

void Piano::reset()
{
    for (auto& v : voices)
        v.active = false;

    convolution.reset();
    limiterGainDb = 0;
    tailLeft = 0;
}

void Piano::buildRoom()
{
    const int length = (int) (sampleRate * roomSeconds), preDelay = (int) (0.011 * sampleRate);
    juce::AudioBuffer<float> impulse (2, length);
    impulse.clear();

    for (int ch = 0; ch < 2; ++ch)
    {
        juce::Random noise (ch == 0 ? 0x2545f491 : 0x1e3779b9);
        auto* d = impulse.getWritePointer (ch);
        double lp1 = 0, lp2 = 0, energy = 0;

        for (int i = preDelay; i < length; ++i)
        {
            const double t = (i - preDelay) / sampleRate;
            const double cutoff = 700.0 + 6500.0 * std::exp (-t / 0.12);
            const double a = 1.0 - std::exp (-juce::MathConstants<double>::twoPi * cutoff / sampleRate);
            lp1 += a * (noise.nextDouble() * 2.0 - 1.0 - lp1);
            lp2 += a * (lp1 - lp2);
            d[i] = (float) (lp2 * std::exp (-6.9 * t / (roomSeconds * 0.95)) * std::min (1.0, t / 0.006));
            energy += d[i] * d[i];
        }

        impulse.applyGain (ch, 0, length, (float) (0.5 / std::sqrt (energy)));
    }

    convolution.loadImpulseResponse (std::move (impulse), sampleRate, juce::dsp::Convolution::Stereo::yes,
                                     juce::dsp::Convolution::Trim::no, juce::dsp::Convolution::Normalise::no);
}

void Piano::noteOn (const Event& event)
{
    const int note = event.note;

    if (waves == nullptr || note < lowestNote || note > highestNote)
        return;

    Voice *free = nullptr, *oldestHeld = nullptr, *oldestReleased = nullptr;
    int held = 0;

    for (auto& v : voices)
    {
        if (! v.active)
        {
            free = &v;
            continue;
        }

        if (v.note == note)
            v.release (0.05, sampleRate);

        auto& oldest = v.releasing ? oldestReleased : oldestHeld;
        if (oldest == nullptr || v.order < oldest->order)
            oldest = &v;

        held += v.releasing ? 0 : 1;
    }

    // Letting go early keeps voices free, so that hardly any has to be cut off while it sounds.
    if (held >= mostHeld)
        oldestHeld->release (0.02, sampleRate);

    auto& voice = free != nullptr ? *free : oldestReleased != nullptr ? *oldestReleased : *oldestHeld;
    voice = Voice {};
    voice.active = true;
    voice.source = event.source;
    voice.note = note;
    voice.delay = std::max (0, event.delay);
    voice.order = ++strikeCount;

    const double v = juce::jlimit (0.02, 1.0, (double) event.velocity);
    const double f = frequencyOf (note), decay = std::exp2 (-(note - 60) / 24.0);
    const double level = 0.15 * std::pow (v, 1.6);
    const double attack = 0.0015 + 0.004 * (1 - v) + 0.0015 * juce::jlimit (0.0, 1.0, decay - 1);
    const int strings = note < 34 ? 1 : note < 48 ? 2 : 3;

    struct Shape { double peak, sustain, tau1, tau2; };
    const std::array<Shape, numBands> shapes { {
        { 1.0, 0.42, 0.3 * decay, std::min (9.0, 3.2 * std::pow (decay, 1.3)) },
        { 0.4 + 0.6 * v, 0.3, 0.18 * decay, std::min (5.0, 1.3 * std::pow (decay, 1.2)) },
        { std::pow (v, 1.3), 0.15, 0.06 * std::pow (decay, 0.7), std::min (2.0, 0.45 * decay) },
    } };
    const std::array<double, 3> detuneCents { 0.0, 0.6 + random.nextDouble(), -(0.4 + random.nextDouble()) };

    double seconds = 0.2;
    const auto& key = (*waves)->keys[(size_t) (note - lowestNote)];

    for (size_t i = 0; i < numBands; ++i)
    {
        if (key[i].frequency <= 0)
            continue;

        auto& band = voice.bands[i];
        const auto& shape = shapes[i];
        band.numStrings = i < 2 ? strings : 1;
        band.table = key[i].table.data();
        band.size = tableSize[i];

        for (int s = 0; s < band.numStrings; ++s)
            band.strings[(size_t) s].step = key[i].frequency * std::exp2 (detuneCents[(size_t) s] / 1200.0) * band.size / sampleRate;

        band.peak = (float) (level * shape.peak / std::sqrt (band.numStrings) / (band.numStrings > 1 ? 1.25 : 1.0));
        band.sustain = (float) (band.peak * shape.sustain);
        band.attackLeft = std::max (1, (int) (attack * sampleRate));
        band.attackStep = band.peak / (float) band.attackLeft;
        band.decay1Left = (int) (2.5 * shape.tau1 * sampleRate);
        band.decay1 = (float) (1.0 - std::exp (-1.0 / (shape.tau1 * sampleRate)));
        band.decay2 = (float) (1.0 - std::exp (-1.0 / (shape.tau2 * sampleRate)));
        seconds = std::max (seconds, attack + 2.5 * shape.tau1 + 6.5 * shape.tau2);
    }
    voice.samplesLeft = (int) (seconds * sampleRate);

    {
        const double cutoff = std::min (0.45 * sampleRate, juce::jlimit (300.0, 18000.0, f * (2.5 + 22 * v * v) + 400 + 2500 * v));
        const double w = juce::MathConstants<double>::twoPi * cutoff / sampleRate, alpha = std::sin (w) / 2, a0 = 1 + alpha;
        voice.tone.b0 = voice.tone.b2 = (float) ((1 - std::cos (w)) / 2 / a0);
        voice.tone.b1 = 2 * voice.tone.b0;
        voice.tone.a1 = (float) (-2 * std::cos (w) / a0);
        voice.tone.a2 = (float) ((1 - alpha) / a0);
    }
    {
        const double centre = juce::jlimit (500.0, 7500.0, f * 3 + 900 + 2600 * v);
        const double w = juce::MathConstants<double>::twoPi * centre / sampleRate, alpha = std::sin (w) / 1.2, a0 = 1 + alpha;
        voice.hammer.b0 = (float) (alpha / a0);
        voice.hammer.b2 = -voice.hammer.b0;
        voice.hammer.a1 = (float) (-2 * std::cos (w) / a0);
        voice.hammer.a2 = (float) ((1 - alpha) / a0);
        voice.hammerGain = (float) (level * (0.35 + 0.45 * v));
        voice.hammerDecay = (float) std::exp (-1.0 / ((0.004 + 0.008 * (1 - v)) * sampleRate));
    }

    voice.damperSeconds = note >= 89 ? 0.35 : juce::jlimit (0.022, 0.048, 0.022 + 0.012 * decay);
    const double pan = (juce::jlimit (-1.0, 1.0, (note - 60) / 36.0) * 0.35 + 1) * juce::MathConstants<double>::pi / 4;
    voice.left = (float) std::cos (pan);
    voice.right = (float) std::sin (pan);
}

void Piano::noteOff (const Event& event)
{
    for (auto& v : voices)
        if (v.active && ! v.releasing && v.source == event.source && v.note == event.note)
            v.release (v.damperSeconds, sampleRate);
}

void Piano::render (juce::AudioBuffer<float>& out, std::span<const Event> events)
{
    if (bus.getNumSamples() == 0 || out.getNumChannels() == 0)
    {
        out.clear();
        return;
    }

    auto event = events.begin();

    for (int start = 0, n; start < out.getNumSamples(); start += n)
    {
        n = std::min (out.getNumSamples() - start, bus.getNumSamples());
        bus.clear (0, n);
        int done = 0;

        for (; event != events.end() && event->sample < start + n; ++event)
        {
            const int at = std::max (done, event->sample - start);
            renderVoices (done, at - done);
            done = at;

            if (event->on)
                noteOn (*event);
            else
                noteOff (*event);
        }

        renderVoices (done, n - done);

        if (tailLeft > 0)
            addRoomAndLimit (n);

        if (out.getNumChannels() > 1)
        {
            out.copyFrom (0, start, bus, 0, 0, n);
            out.copyFrom (1, start, bus, 1, 0, n);
        }
        else
        {
            out.copyFrom (0, start, bus.getReadPointer (0), n, 0.5f);
            out.addFrom (0, start, bus, 1, 0, n, 0.5f);
        }
    }
}

void Piano::renderVoices (int start, int n)
{
    if (n <= 0)
        return;

    auto *left = bus.getWritePointer (0, start), *right = bus.getWritePointer (1, start);

    for (auto& v : voices)
    {
        if (! v.active)
            continue;

        tailLeft = (int) (roomSeconds * sampleRate) + 2 * bus.getNumSamples();
        const int first = std::min (v.delay, n);
        v.delay -= first;

        for (int i = first; i < n; ++i)
        {
            float y = 0;
            for (auto& band : v.bands)
                if (band.numStrings > 0)
                    y += band.next();

            y = v.tone.next (y) + v.hammer.next ((random.nextFloat() * 2 - 1) * v.hammerGain);
            v.hammerGain *= v.hammerDecay;

            if (v.releasing)
                v.damper -= v.damper * v.damperDecay;

            y *= v.damper;
            left[i] += y * v.left;
            right[i] += y * v.right;

            if (--v.samplesLeft <= 0 || v.damper < 1.0e-4f)
            {
                v.active = false;
                break;
            }
        }
    }
}

void Piano::addRoomAndLimit (int n)
{
    auto *left = bus.getWritePointer (0), *right = bus.getWritePointer (1);

    for (int i = 0; i < n; ++i)
        room.setSample (0, i, (left[i] + right[i]) * 0.5f * roomSend);
    room.copyFrom (1, 0, room, 0, 0, n);

    auto block = juce::dsp::AudioBlock<float> (room).getSubBlock (0, (size_t) n);
    convolution.process (juce::dsp::ProcessContextReplacing<float> (block));

    constexpr float threshold = -9, knee = 6, slope = 1.0f / 12 - 1, makeUpDb = 4.95f;

    for (int i = 0; i < n; ++i)
    {
        const float l = left[i] + room.getSample (0, i), r = right[i] + room.getSample (1, i);
        const float over = juce::Decibels::gainToDecibels (std::max (std::abs (l), std::abs (r))) - threshold;
        const float target = over <= 0 ? 0 : over < knee ? slope * over * over / (2 * knee) : slope * (over - knee / 2);
        limiterGainDb += (target - limiterGainDb) * (target < limiterGainDb ? limiterAttack : limiterRelease);

        const float gain = juce::Decibels::decibelsToGain (limiterGainDb + makeUpDb) * outputGain;
        left[i] = softClip (l * gain);
        right[i] = softClip (r * gain);
    }

    tailLeft -= n;
    if (tailLeft <= 0)
        limiterGainDb = 0;
}
