#include "Instrument.h"
#include <BinaryData.h>
#include <juce_audio_formats/juce_audio_formats.h>

namespace
{
constexpr int lowestNote = 21, highestNote = 108;
constexpr double twoPi = juce::MathConstants<double>::twoPi;

/** seconds: how long bass and middle ring; high: how much shorter the treble does; wet: how much of the room is heard. */
struct Room { double seconds, high, preDelay; float wet; };

struct Settings { const char* data; int size; float gain; double release; Room room; float chorus; };

const std::array<Settings, 2> settings { {
    { BinaryData::piano_bin, BinaryData::piano_binSize, 0.34f, 0.11, { 2.6, 0.4, 0.022, 0.2f }, 0.0f },
    { BinaryData::warmkeys_bin, BinaryData::warmkeys_binSize, 0.085f, 0.12, { 2.1, 0.6, 0.012, 0.2f }, 0.3f },
} };

constexpr float outputGain = 0.85f;

double frequencyOf (int note) { return 440.0 * std::exp2 ((note - 69) / 12.0); }

float softClip (float x)
{
    constexpr float knee = 0.8f, headroom = 0.18f;
    const float a = std::abs (x);
    return a <= knee ? x : std::copysign (knee + headroom * std::tanh ((a - knee) / headroom), x);
}

/** A second-order filter for two channels, with the coefficients of WebAudio's BiquadFilterNode. */
struct StereoFilter
{
    float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
    std::array<float, 2> z1 {}, z2 {};

    void set (bool highPass, double hz, double resonanceDb, double sampleRate)
    {
        const double w = twoPi * std::min (hz, 0.49 * sampleRate) / sampleRate, c = std::cos (w);
        const double alpha = std::sin (w) / (2 * std::pow (10.0, resonanceDb / 20)), a0 = 1 + alpha;
        b0 = b2 = (float) ((highPass ? 1 + c : 1 - c) / 2 / a0);
        b1 = highPass ? -2 * b0 : 2 * b0;
        a1 = (float) (-2 * c / a0);
        a2 = (float) ((1 - alpha) / a0);
    }

    float next (size_t channel, float x)
    {
        const float y = b0 * x + z1[channel];
        z1[channel] = b1 * x - a1 * y + z2[channel];
        z2[channel] = b2 * x - a2 * y;
        return y;
    }
};

/** A few early reflections, then a dense tail whose treble dies away faster than its bass. */
juce::AudioBuffer<float> impulseOf (const Room& room, double rate)
{
    const int length = (int) (rate * room.seconds * 1.1), first = (int) (room.preDelay * rate);
    juce::AudioBuffer<float> impulse (2, length);
    impulse.clear();

    for (int ch = 0; ch < 2; ++ch)
    {
        // The generator of the page the sounds were chosen on, so the room is the same one.
        juce::uint32 seed = ch == 0 ? 29 : 71;
        const auto random = [&seed]
        {
            seed += 0x6D2B79F5u;
            juce::uint32 t = (seed ^ (seed >> 15)) * (1u | seed);
            t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
            return (double) (t ^ (t >> 14)) / 4294967296.0;
        };
        const auto smoothing = [rate] (double hz) { return 1 - std::exp (-twoPi * hz / rate); };
        const double a0 = smoothing (180), a1 = smoothing (1200), a2 = smoothing (6500);
        auto* d = impulse.getWritePointer (ch);
        double low = 0, all = 0, sub = 0, energy = 0;

        for (int i = first; i < length; ++i)
        {
            const double t = (i - first) / rate, noise = random() * 2 - 1;
            low += a1 * (noise - low);
            all += a2 * (noise - all);
            sub += a0 * (low - sub);
            d[i] = (float) (((low - sub) * 1.6 * std::exp (-6.9 * t / room.seconds) + (all - low) * 0.8 * std::exp (-6.9 * t / (room.seconds * room.high)))
                            * (1 - std::exp (-t / 0.018)));
        }

        for (int k = 0; k < 7; ++k)
        {
            const int at = first + (int) ((0.004 + 0.045 * random()) * rate);
            for (int j = 0; j < 40; ++j)
                d[at + j] += (float) ((k % 2 != 0 ? -0.05 : 0.05) * (1 - k / 9.0) * std::sin (juce::MathConstants<double>::pi * j / 40));
        }

        for (int i = 0; i < length; ++i)
            energy += d[i] * d[i];

        impulse.applyGain (ch, 0, length, (float) (1 / std::sqrt (energy)));
    }

    return impulse;
}
}

//==============================================================================
/** One recorded note: stereo, 16 bits, with a frame before the start and a few after the end for the interpolation. */
struct Instrument::Recording
{
    int note = 0, frames = 0, loopStart = 0, loopEnd = 0;    // loopEnd 0: plays once
    float gain = 0;
    std::vector<juce::int16> data;

    const juce::int16* frame (int index) const { return data.data() + 2 * (index + 1); }
    juce::int16* frame (int index) { return data.data() + 2 * (index + 1); }

    void read (const char* ogg, size_t size)
    {
        juce::OggVorbisAudioFormat format;
        const std::unique_ptr<juce::AudioFormatReader> reader (format.createReaderFor (new juce::MemoryInputStream (ogg, size, false), true));
        data.assign ((size_t) (2 * (frames + 4)), 0);

        if (reader == nullptr)
        {
            jassertfalse;
            return;
        }

        juce::AudioBuffer<float> decoded (2, frames);
        decoded.clear();
        reader->read (&decoded, 0, (int) std::min ((juce::int64) frames, reader->lengthInSamples), 0, true, true);

        for (int i = 0; i < frames; ++i)
            for (int ch = 0; ch < 2; ++ch)
                frame (i)[ch] = (juce::int16) juce::roundToInt (juce::jlimit (-1.0f, 1.0f, decoded.getSample (ch, i)) * 32767.0f);

        if (loopEnd <= 0)
            return;

        // The loop closes by itself (see make-sounds.mjs); this only hides what the compression added.
        constexpr int blend = 256;
        for (int i = 0; i < blend; ++i)
            for (int ch = 0; ch < 2; ++ch)
            {
                const float k = (float) (i + 1) / blend;
                auto& x = frame (loopEnd - blend + i)[ch];
                x = (juce::int16) juce::roundToInt ((float) x * (1 - k) + (float) frame (loopStart - blend + i)[ch] * k);
            }

        for (int i = 0; i < 3; ++i)
            std::copy_n (frame (loopStart + i), 2, frame (loopEnd + i));
    }
};

struct Instrument::Recordings
{
    struct Layered { std::unique_ptr<Recording> soft, loud; };    // the warm keys have only loud ones

    std::vector<Layered> keys;    // by note
    std::atomic<bool> started { false }, ready { false };
    std::atomic<int> left { 0 };
    juce::WaitableEvent finished { true };

    const Layered& nearest (int note) const
    {
        return *std::min_element (keys.begin(), keys.end(), [note] (const auto& a, const auto& b) { return std::abs (a.loud->note - note) < std::abs (b.loud->note - note); });
    }
};

/** Shared by all instances of the plugin; the last one to go takes it along. */
struct Instrument::Library
{
    std::array<Recordings, numSounds> sounds;
    juce::ThreadPool threads { juce::ThreadPoolOptions {}.withThreadName ("Bullfinch sounds").withNumberOfThreads (juce::jlimit (1, 4, juce::SystemStats::getNumCpus() - 1)) };

    void load (size_t index)
    {
        auto& sound = sounds[index];

        if (sound.started.exchange (true))
            return;

        const char* pack = settings[index].data;
        const auto headerSize = (size_t) juce::ByteOrder::littleEndianInt (pack);
        const auto header = juce::JSON::parse (juce::String::fromUTF8 (pack + 4, (int) headerSize));
        const char* files = pack + 4 + headerSize;
        const auto* samples = header["samples"].getArray();

        if (samples == nullptr)
        {
            jassertfalse;
            return;
        }

        struct Job { Recording* target; const char* data; size_t size; };
        std::vector<Job> jobs;

        for (const auto& s : *samples)
        {
            auto recording = std::make_unique<Recording>();
            jobs.push_back ({ recording.get(), files + (int) s["offset"], (size_t) (int) s["bytes"] });
            recording->note = s["note"];
            recording->gain = (float) s["gain"];
            recording->frames = s["frames"];

            if (const auto* loop = s["loop"].getArray(); loop != nullptr && loop->size() == 2)
            {
                recording->loopStart = (*loop)[0];
                recording->loopEnd = (*loop)[1];
            }


            if (sound.keys.empty() || (sound.keys.back().soft != nullptr ? sound.keys.back().soft : sound.keys.back().loud)->note != recording->note)
                sound.keys.emplace_back();

            ((int) s["layer"] == 0 ? sound.keys.back().soft : sound.keys.back().loud) = std::move (recording);
        }

        // Only now, with every key in its place: the last job to end declares the sound ready.
        sound.left = (int) jobs.size();

        for (const auto& job : jobs)
            threads.addJob ([&sound, job]
            {
                job.target->read (job.data, job.size);

                if (--sound.left == 0)
                {
                    sound.ready = true;
                    sound.finished.signal();
                }
            });
    }
};

//==============================================================================
struct Instrument::Voice
{
    bool active = false, releasing = false;
    size_t sound = 0;
    int source = 0, note = 0, delay = 0;
    juce::uint64 order = 0;
    std::array<const Recording*, 2> layers {};
    std::array<float, 2> gains {};
    int numLayers = 0, frames = 0;
    double position = 0, step = 1;
    StereoFilter tone;
    float damper = 1, damperDecay = 0;
    double damperSeconds = 0.1;

    void release (double seconds, double rate)
    {
        releasing = true;
        damperDecay = std::max (damperDecay, (float) (1.0 - std::exp (-1.0 / (seconds * rate))));
    }

    /** Adds to the bus; returns false once the note is over. */
    bool render (float* left, float* right, int n)
    {
        for (int i = 0; i < n; ++i)
        {
            const auto index = (int) position;
            const auto t = (float) (position - index);
            float l = 0, r = 0;

            for (int k = 0; k < numLayers; ++k)
            {
                const auto& recording = *layers[(size_t) k];
                if (index >= recording.frames)
                    continue;

                const auto* p = recording.frame (index - 1);
                const auto at = [p, t] (int ch)    // four-point Hermite
                {
                    const float a = p[ch], b = p[2 + ch], c = p[4 + ch], d = p[6 + ch];
                    return b + 0.5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
                };
                l += at (0) * gains[(size_t) k];
                r += at (1) * gains[(size_t) k];
            }

            if (releasing)
                damper -= damper * damperDecay;

            left[i] += tone.next (0, l) * damper;
            right[i] += tone.next (1, r) * damper;
            position += step;

            if (const auto& first = *layers[0]; first.loopEnd > 0)
            {
                if (position >= first.loopEnd)
                    position -= first.loopEnd - first.loopStart;
            }
            else if (position >= frames)
            {
                return false;
            }

            if (damper < 1.0e-4f)
                return false;
        }

        return true;
    }
};

//==============================================================================
/** What one sound's notes go through together: chorus, room and limiter. Costs nothing while it is silent. */
struct Instrument::Bus
{
    explicit Bus (const Settings& s) : setup (s) {}

    const Settings& setup;
    juce::AudioBuffer<float> audio, room;
    juce::dsp::Convolution convolution { juce::dsp::Convolution::NonUniform { 512 } };
    double sampleRate = 0;
    float limiterGainDb = 0, limiterAttack = 0, limiterRelease = 0;
    int tailLeft = 0;    // samples until the room is silent; nothing is computed after that

    struct Tap { double seconds, rate, depth; float side; double phase = 0; std::array<float, 4> pan {}; };
    std::array<Tap, 3> taps { { { 0.0092, 0.31, 0.0017, -0.8f }, { 0.0121, 0.43, -0.0017, 0.8f }, { 0.0157, 0.57, 0.0017, 0.24f } } };
    StereoFilter aboveBass;
    juce::AudioBuffer<float> delayLine;
    int delayAt = 0;

    void prepare (double newRate, int newBlockSize)
    {
        audio.setSize (2, newBlockSize);
        room.setSize (2, newBlockSize);

        // Loaded before prepare(), the room is there from the first block, which matters when a host renders offline.
        if (! juce::exactlyEqual (sampleRate, newRate))
            convolution.loadImpulseResponse (impulseOf (setup.room, newRate), newRate, juce::dsp::Convolution::Stereo::yes,
                                             juce::dsp::Convolution::Trim::no, juce::dsp::Convolution::Normalise::no);

        sampleRate = newRate;
        convolution.prepare ({ sampleRate, (juce::uint32) newBlockSize, 2 });
        limiterAttack = (float) (1 - std::exp (-1 / (0.002 * sampleRate)));
        limiterRelease = (float) (1 - std::exp (-1 / (0.18 * sampleRate)));
        delayLine.setSize (2, juce::nextPowerOfTwo ((int) (0.02 * sampleRate) + 4));
        aboveBass.set (true, 200, 0.6, sampleRate);

        for (auto& tap : taps)
        {
            // Equal-power panning of a stereo signal: { left to left, right to left, left to right, right to right }.
            const float angle = (tap.side <= 0 ? tap.side + 1 : tap.side) * juce::MathConstants<float>::halfPi;
            tap.pan = tap.side <= 0 ? std::array { 1.0f, std::cos (angle), 0.0f, std::sin (angle) }
                                    : std::array { std::cos (angle), 0.0f, std::sin (angle), 1.0f };
        }
    }

    void reset()
    {
        convolution.reset();
        delayLine.clear();
        aboveBass.z1 = aboveBass.z2 = {};
        limiterGainDb = 0;
        tailLeft = 0;
    }

    void addChorus (int n)
    {
        auto *left = audio.getWritePointer (0), *right = audio.getWritePointer (1);
        auto *lineL = delayLine.getWritePointer (0), *lineR = delayLine.getWritePointer (1);
        const int mask = delayLine.getNumSamples() - 1;

        for (auto& tap : taps)
            tap.phase = std::fmod (tap.phase, twoPi);

        for (int i = 0; i < n; ++i)
        {
            lineL[delayAt] = aboveBass.next (0, left[i]);
            lineR[delayAt] = aboveBass.next (1, right[i]);

            for (auto& tap : taps)
            {
                const auto behind = (float) ((tap.seconds + tap.depth * std::sin (tap.phase)) * sampleRate);
                const int whole = (int) behind;
                const float part = behind - (float) whole;
                const int a = (delayAt - whole) & mask, b = (a - 1) & mask;
                const float l = lineL[a] + part * (lineL[b] - lineL[a]), r = lineR[a] + part * (lineR[b] - lineR[a]);
                left[i] += setup.chorus * (l * tap.pan[0] + r * tap.pan[1]);
                right[i] += setup.chorus * (l * tap.pan[2] + r * tap.pan[3]);
                tap.phase += twoPi * tap.rate / sampleRate;
            }

            delayAt = (delayAt + 1) & mask;
        }
    }

    /** Adds the finished sound to out. */
    void finish (float* outL, float* outR, int n)
    {
        if (setup.chorus > 0)
            addChorus (n);

        auto *left = audio.getWritePointer (0), *right = audio.getWritePointer (1);

        for (int ch = 0; ch < 2; ++ch)
            room.copyFrom (ch, 0, audio.getReadPointer (ch), n, setup.room.wet * 1.6f);

        auto block = juce::dsp::AudioBlock<float> (room).getSubBlock (0, (size_t) n);
        convolution.process (juce::dsp::ProcessContextReplacing<float> (block));

        constexpr float threshold = -9, knee = 6, slope = 1.0f / 12 - 1, makeUpDb = 3.75f;

        for (int i = 0; i < n; ++i)
        {
            const float l = left[i] + room.getSample (0, i), r = right[i] + room.getSample (1, i);
            const float over = juce::Decibels::gainToDecibels (std::max (std::abs (l), std::abs (r))) - threshold;
            const float target = over <= 0 ? 0 : over < knee ? slope * over * over / (2 * knee) : slope * (over - knee / 2);
            limiterGainDb += (target - limiterGainDb) * (target < limiterGainDb ? limiterAttack : limiterRelease);

            const float gain = juce::Decibels::decibelsToGain (limiterGainDb + makeUpDb) * outputGain;
            outL[i] += l * gain;
            outR[i] += r * gain;
        }

        tailLeft -= n;
        if (tailLeft <= 0)
            reset();
    }
};

//==============================================================================
Instrument::Instrument() : voices ((size_t) maxVoices)
{
    for (size_t i = 0; i < buses.size(); ++i)
        buses[i] = std::make_unique<Bus> (settings[i]);
}

Instrument::~Instrument() = default;

void Instrument::load (Sound sound)
{
    if (library != nullptr)
        (*library)->load ((size_t) sound);
}

bool Instrument::isLoaded (Sound sound) const
{
    return library != nullptr && (*library)->sounds[(size_t) sound].ready;
}

bool Instrument::waitUntilLoaded (Sound sound)
{
    load (sound);
    return library != nullptr && (*library)->sounds[(size_t) sound].finished.wait (10000);
}

void Instrument::prepare (double newSampleRate, int maxBlockSize)
{
    if (library == nullptr)
        library = std::make_unique<juce::SharedResourcePointer<Library>>();

    sampleRate = newSampleRate;
    blockSize = std::max (1, maxBlockSize);

    mix.setSize (2, blockSize);

    for (auto& bus : buses)
        bus->prepare (sampleRate, blockSize);

    reset();
}

void Instrument::reset()
{
    for (auto& v : voices)
        v.active = false;

    for (auto& bus : buses)
        bus->reset();
}

void Instrument::noteOn (const Event& event, size_t sound)
{
    const int note = event.note;

    if (note < lowestNote || note > highestNote)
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
    voice.sound = sound;
    voice.source = event.source;
    voice.note = note;
    voice.delay = std::max (0, event.delay);
    voice.order = ++strikeCount;

    const double v = juce::jlimit (0.02, 1.0, (double) event.velocity);
    const auto& key = (*library)->sounds[sound].nearest (note);
    const auto level = (float) std::pow (v, 1.4) * settings[sound].gain / 32767.0f;
    // The strings of the two recordings swing together, so their shares add up without a dip.
    const float loud = key.soft == nullptr ? 1.0f : (float) juce::jlimit (0.0, 1.0, (v - 0.35) / 0.25);

    for (const auto& [recording, share] : { std::pair { key.loud.get(), loud }, std::pair { key.soft.get(), 1 - loud } })
        if (recording != nullptr && share > 0)
        {
            voice.layers[(size_t) voice.numLayers] = recording;
            voice.gains[(size_t) voice.numLayers++] = recording->gain * level * share;
            voice.frames = std::max (voice.frames, recording->frames);
        }

    voice.step = std::exp2 ((note - key.loud->note) / 12.0) * 44100.0 / sampleRate;
    voice.tone.set (false, juce::jlimit (500.0, 20000.0, (frequencyOf (note) * 6 + 9000 * v) * 2.2), 0, sampleRate);
    // The highest strings of a piano have no dampers.
    voice.damperSeconds = sound == (size_t) Sound::piano && note >= 89 ? 0.35 : settings[sound].release * (note < 48 ? 1.3 : 1.0);
}

void Instrument::noteOff (const Event& event)
{
    for (auto& v : voices)
        if (v.active && ! v.releasing && v.source == event.source && v.note == event.note)
            v.release (v.damperSeconds, sampleRate);
}

void Instrument::render (juce::AudioBuffer<float>& out, std::span<const Event> events, Sound wanted)
{
    out.clear();

    if (blockSize == 0 || out.getNumChannels() == 0)
        return;

    const auto other = wanted == Sound::piano ? Sound::warmKeys : Sound::piano;
    const auto sound = isLoaded (wanted) || ! isLoaded (other) ? wanted : other;
    const bool playable = isLoaded (sound), stereo = out.getNumChannels() > 1;
    auto event = events.begin();

    for (int start = 0, n; start < out.getNumSamples(); start += n)
    {
        n = std::min (out.getNumSamples() - start, blockSize);
        int done = 0;

        for (auto& bus : buses)
            bus->audio.clear (0, n);

        for (; event != events.end() && event->sample < start + n; ++event)
        {
            const int at = std::max (done, event->sample - start);
            renderVoices (done, at - done);
            done = at;

            if (! event->on)
                noteOff (*event);
            else if (playable)
                noteOn (*event, (size_t) sound);
        }

        renderVoices (done, n - done);

        mix.clear (0, n);

        for (auto& bus : buses)
            if (bus->tailLeft > 0)
                bus->finish (mix.getWritePointer (0), mix.getWritePointer (1), n);

        const auto *left = mix.getReadPointer (0), *right = mix.getReadPointer (1);

        for (int i = 0; i < n; ++i)
        {
            const float l = softClip (left[i]), r = softClip (right[i]);
            out.setSample (0, start + i, stereo ? l : 0.5f * (l + r));
            if (stereo)
                out.setSample (1, start + i, r);
        }
    }
}

void Instrument::renderVoices (int start, int n)
{
    if (n <= 0)
        return;

    for (auto& v : voices)
    {
        if (! v.active)
            continue;

        auto& bus = *buses[v.sound];
        bus.tailLeft = (int) (tailSeconds * sampleRate) + 2 * blockSize;
        const int first = std::min (v.delay, n);
        v.delay -= first;
        v.active = v.render (bus.audio.getWritePointer (0, start + first), bus.audio.getWritePointer (1, start + first), n - first);
    }
}
