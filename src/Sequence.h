#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>

/** One chord as plain notes. Times are in quarter notes from the start of the song. */
struct ChordEvent
{
    static constexpr int maxNotes = 16;

    double start = 0, beats = 0;
    std::array<uint8_t, maxNotes> notes {};
    int numNotes = 0;

    void add (int note)
    {
        if (numNotes < maxNotes && note >= 0 && note < 128)
            notes[(size_t) numNotes++] = (uint8_t) note;
    }
};

struct BeatRange
{
    double start = 0, beats = 0;
};

struct Sequence
{
    std::vector<ChordEvent> events;    // sorted by start
    std::vector<BeatRange> sections;

    BeatRange whole() const
    {
        return events.empty() ? BeatRange {} : BeatRange { 0, events.back().start + events.back().beats };
    }

    BeatRange section (int index) const
    {
        return index >= 0 && index < (int) sections.size() ? sections[(size_t) index] : BeatRange {};
    }
};

/**
 * Turns a running beat position into sample-accurate chord starts and ends.
 *
 * Beats passed to process() count from the start of the range and may run past its end (loop).
 * Consecutive blocks cover half-open beat windows that share their borders, so rounding in the
 * host's position can neither skip nor repeat a chord. The borders lie half a sample before the
 * blocks, so a chord due on the first sample of a block is never pulled into the previous one.
 *
 * Sink needs chordOn (const ChordEvent&, int sample) and chordOff (const ChordEvent&, int sample),
 * called in time order.
 */
class SequencePlayer
{
public:
    /** Chords end slightly early, so a repeated note is always released before it is struck again. */
    static constexpr double gateGap = 1.0 / 64.0;

    template <typename Sink>
    void process (const Sequence& seq, BeatRange range, bool loop, double beat, double beatsPerSample,
                  int firstSample, int numSamples, Sink&& sink)
    {
        if (range.beats <= 0 || numSamples <= 0 || beatsPerSample <= 0)
        {
            stop (sink, firstSample);
            return;
        }

        const double windowStart = beat - 0.5 * beatsPerSample;
        const bool continues = running && sameRange (range, lastRange) && std::abs (windowStart - expectedBeat) < jumpTolerance;
        const double from = continues ? expectedBeat : windowStart;
        const double to = std::max (from, windowStart + numSamples * beatsPerSample);

        const auto sampleAt = [&] (double b)
        {
            const auto offset = (int) std::lround ((b - beat) / beatsPerSample);
            return firstSample + std::clamp (offset, 0, numSamples - 1);
        };

        if (! continues)
        {
            stop (sink, firstSample);
            startChordUnderway (seq, range, loop, from, firstSample, sink);
        }

        const auto firstCycle = loop ? (long) std::floor (std::max (0.0, from) / range.beats) : 0L;
        const auto lastCycle  = loop ? (long) std::floor (std::max (0.0, to) / range.beats) : 0L;

        for (auto cycle = firstCycle; cycle <= lastCycle; ++cycle)
        {
            for (const auto& e : seq.events)
            {
                if (! contains (range, e))
                    continue;

                const double on = (double) cycle * range.beats + e.start - range.start;

                if (on < from || on >= to)
                    continue;

                if (sounding && offBeat <= on)
                    release (sink, sampleAt (offBeat));

                release (sink, sampleAt (on));
                strike (sink, e, sampleAt (on), on + e.beats - gateGap);
            }
        }

        if (sounding && offBeat < to)
            release (sink, sampleAt (offBeat));

        running = true;
        lastRange = range;
        expectedBeat = to;
    }

    template <typename Sink>
    void stop (Sink&& sink, int sample)
    {
        release (sink, sample);
        running = false;
    }

private:
    static constexpr double jumpTolerance = 0.02;      // beats; larger differences are jumps of the transport
    static constexpr double shortestUnderway = 0.05;   // beats

    static bool sameRange (BeatRange a, BeatRange b)
    {
        return std::abs (a.start - b.start) < 1e-9 && std::abs (a.beats - b.beats) < 1e-9;
    }

    static bool contains (BeatRange r, const ChordEvent& e)
    {
        return e.start >= r.start - 1e-9 && e.start < r.start + r.beats - 1e-9;
    }

    /** When playback starts inside a chord, the rest of that chord is played. */
    template <typename Sink>
    void startChordUnderway (const Sequence& seq, BeatRange range, bool loop, double beat, int sample, Sink&& sink)
    {
        if (beat <= 0 || (! loop && beat >= range.beats))
            return;

        const double cycleStart = loop ? std::floor (beat / range.beats) * range.beats : 0.0;

        for (const auto& e : seq.events)
        {
            const double on = cycleStart + e.start - range.start, off = on + e.beats - gateGap;

            if (contains (range, e) && on < beat && off - beat > shortestUnderway)
            {
                strike (sink, e, sample, off);
                return;
            }
        }
    }

    template <typename Sink>
    void strike (Sink&& sink, const ChordEvent& e, int sample, double off)
    {
        current = e;
        offBeat = off;
        sounding = true;
        sink.chordOn (current, sample);
    }

    template <typename Sink>
    void release (Sink&& sink, int sample)
    {
        if (! sounding)
            return;

        sounding = false;
        sink.chordOff (current, sample);
    }

    ChordEvent current;    // a copy: the sequence may be replaced while the chord sounds
    double offBeat = 0, expectedBeat = 0;
    BeatRange lastRange;
    bool sounding = false, running = false;
};
