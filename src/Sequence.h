#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <vector>

/** Times are in quarter notes from the start of the song. */
struct NoteEvent
{
    double start = 0, beats = 0;
    int note = 0;
    float velocity = 0.7f;
};

struct BeatRange
{
    double start = 0, beats = 0;
};

struct Sequence
{
    std::vector<NoteEvent> notes;      // sorted by start
    std::vector<BeatRange> sections;

    BeatRange whole() const
    {
        double end = 0;
        for (const auto& n : notes)
            end = std::max (end, n.start + n.beats);
        for (const auto& s : sections)
            end = std::max (end, s.start + s.beats);
        return { 0, end };
    }

    BeatRange section (int index) const
    {
        return index >= 0 && index < (int) sections.size() ? sections[(size_t) index] : BeatRange {};
    }
};

/**
 * Turns a running beat position into sample-accurate note starts and ends.
 *
 * Beats passed to process() count from the start of the range and may run past its end (loop).
 * Consecutive blocks cover half-open beat windows that share their borders, so rounding in the
 * host's position can neither skip nor repeat a note. The borders lie half a sample before the
 * blocks, so a note due on the first sample of a block is never pulled into the previous one.
 *
 * Sink needs noteOn (const NoteEvent&, int sample) and noteOff (const NoteEvent&, int sample),
 * called in time order.
 */
class SequencePlayer
{
public:
    /** Notes end slightly early, so a repeated note is always released before it is struck again. */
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
            startNotesUnderway (seq, range, loop, from, firstSample, sink);
        }

        const auto firstCycle = loop ? (long) std::floor (std::max (0.0, from) / range.beats) : 0L;
        const auto lastCycle  = loop ? (long) std::floor (std::max (0.0, to) / range.beats) : 0L;

        for (auto cycle = firstCycle; cycle <= lastCycle; ++cycle)
        {
            for (const auto& n : seq.notes)
            {
                if (! contains (range, n))
                    continue;

                const double on = (double) cycle * range.beats + n.start - range.start;

                if (on < from || on >= to)
                    continue;

                releaseUntil (on, sampleAt, sink);
                strike (sink, n, sampleAt (on), on + lengthOf (n));
            }
        }

        releaseUntil (to, sampleAt, sink);
        running = true;
        lastRange = range;
        expectedBeat = to;
    }

    template <typename Sink>
    void stop (Sink&& sink, int sample)
    {
        for (int i = 0; i < numActive; ++i)
            sink.noteOff (active[(size_t) i].event, sample);

        numActive = 0;
        running = false;
    }

private:
    struct ActiveNote { NoteEvent event; double off; };    // copies: the sequence may be replaced while they sound

    static constexpr int maxActive = 64;
    static constexpr double jumpTolerance = 0.02;      // beats; larger differences are jumps of the transport
    static constexpr double shortestUnderway = 0.05;   // beats

    static double lengthOf (const NoteEvent& n) { return std::max (n.beats - gateGap, n.beats / 2); }

    static bool sameRange (BeatRange a, BeatRange b)
    {
        return std::abs (a.start - b.start) < 1e-9 && std::abs (a.beats - b.beats) < 1e-9;
    }

    static bool contains (BeatRange r, const NoteEvent& n)
    {
        return n.start >= r.start - 1e-9 && n.start < r.start + r.beats - 1e-9;
    }

    /** When playback starts inside a note, the rest of it is played. */
    template <typename Sink>
    void startNotesUnderway (const Sequence& seq, BeatRange range, bool loop, double beat, int sample, Sink&& sink)
    {
        if (beat <= 0 || (! loop && beat >= range.beats))
            return;

        const double cycleStart = loop ? std::floor (beat / range.beats) * range.beats : 0.0;

        for (const auto& n : seq.notes)
        {
            const double on = cycleStart + n.start - range.start, off = on + lengthOf (n);

            if (contains (range, n) && on < beat && off - beat > shortestUnderway)
                strike (sink, n, sample, off);
        }
    }

    template <typename Sink>
    void strike (Sink&& sink, const NoteEvent& n, int sample, double off)
    {
        for (int i = 0; i < numActive; ++i)
            if (active[(size_t) i].event.note == n.note)
                release (i--, sample, sink);

        if (numActive == maxActive)
            release (0, sample, sink);

        active[(size_t) numActive++] = { n, off };
        sink.noteOn (n, sample);
    }

    template <typename Sink>
    void release (int index, int sample, Sink&& sink)
    {
        sink.noteOff (active[(size_t) index].event, sample);
        std::copy (active.begin() + index + 1, active.begin() + numActive, active.begin() + index);
        --numActive;
    }

    template <typename SampleAt, typename Sink>
    void releaseUntil (double beat, SampleAt&& sampleAt, Sink&& sink)
    {
        for (;;)
        {
            int next = -1;

            for (int i = 0; i < numActive; ++i)
                if (active[(size_t) i].off < beat && (next < 0 || active[(size_t) i].off < active[(size_t) next].off))
                    next = i;

            if (next < 0)
                return;

            release (next, sampleAt (active[(size_t) next].off), sink);
        }
    }

    std::array<ActiveNote, maxActive> active;
    int numActive = 0;
    double expectedBeat = 0;
    BeatRange lastRange;
    bool running = false;
};
