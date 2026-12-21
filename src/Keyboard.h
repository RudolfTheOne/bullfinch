#pragma once

#include <algorithm>
#include <array>
#include <bitset>
#include <cstdint>
#include <vector>

/** The notes of one chord, bass first. */
struct KeyChord
{
    std::array<std::uint8_t, 8> notes {};
    int size = 0;
};

/** One chord under each modifier of the right hand: Base, Simple, Rich, Sus, Darker/Brighter, Tension, Bass. */
using KeyVariants = std::array<KeyChord, 7>;

/**
 * What a MIDI keyboard on the track plays. The window works it out (web/engine/keyboard.js) and the plugin
 * keeps it with the project, so the keyboard plays the same with the window closed. It knows notes, not chords.
 */
struct KeyboardMap
{
    enum class Mode { plain, assist };

    bool compiled = false;    // false in projects from before the assistant: keys play as they are
    Mode mode = Mode::plain;
    int split = 60;           // the lowest key of the right hand

    struct Section
    {
        std::array<KeyVariants, 12> left;    // by pitch class of the key
        std::array<int, 12> snap {};          // plain keyboard: where each key lands, in semitones (0 or -1)
        int tonic = 0;                        // the right hand alone, before any chord: the tonic's
    };

    /** A chord of the song, so that the right hand alone can change the one the loop is playing. */
    struct Span
    {
        double start = 0, beats = 0;          // in beats from the start of the song
        KeyVariants variants;
        float velocity = 0.7f;
    };

    std::vector<Section> sections;
    std::vector<Span> spans;                  // sorted by start
    bool hasTarget = false;
    KeyVariants target;                       // the chord selected in the window

    const Section* section (int index) const
    {
        return sections.empty() ? nullptr : &sections[(size_t) std::clamp (index, 0, (int) sections.size() - 1)];
    }

    int spanAt (double beat) const
    {
        for (int i = (int) spans.size(); --i >= 0;)
            if (beat >= spans[(size_t) i].start - 1.0e-6)
                return beat < spans[(size_t) i].start + spans[(size_t) i].beats ? i : -1;

        return -1;
    }

    /** The modifier of a white key of the right hand, counted in white keys from the split point; -1 for others. */
    int modifierOf (int note) const
    {
        const auto white = [] (int n) { return ((0xAB5 >> (n % 12)) & 1) != 0; };    // C D E F G A B

        if (note < split || ! white (note))
            return -1;

        int whites = 0;
        for (int n = split; n < note; ++n)
            whites += white (n) ? 1 : 0;

        return whites % 7;
    }
};

/**
 * The keyboard as a chord assistant. The left hand chooses the chord, the right hand changes its character:
 *
 *   left key                  plays the chord on its note, under the modifier held in the right hand (or Base)
 *   right key, left held      plays the same chord again under that modifier; it stays when the key is let go
 *   right key alone, stopped  plays the selected chord under that modifier (else the last left chord, else the tonic)
 *   right key alone, playing  plays the chord the loop is playing under that modifier
 *
 * A chord sounds while its keys or the sustain pedal are held. Every change strikes all its notes again.
 * Sink needs noteOn (int note, float velocity, int sample) and noteOff (int note, int sample).
 */
class ChordKeyboard
{
public:
    enum class Source { none, left, target, loop };

    struct Context
    {
        const KeyboardMap& map;
        int section = 0;
        bool playing = false;     // the host's transport, with Bullfinch playing along
        double songBeat = -1;
    };

    template <typename Sink>
    void noteOn (const Context& c, int note, float velocity, int sample, Sink&& sink)
    {
        const auto* section = c.map.section (c.section);

        if (section == nullptr || note < 0 || note > 127)
            return;

        if (note < c.map.split)
        {
            left.set ((size_t) note);
            const int pc = note % 12, m = std::max (0, modifier);
            play (section->left[(size_t) pc][(size_t) m], velocity, sample, sink);
            source = Source::left;
            root = lastRoot = pc;
            playedModifier = m;
            chordVelocity = velocity;
            return;
        }

        const int m = c.map.modifierOf (note);

        if (m < 0)
            return;

        modifier = m;
        modifierKey = note;
        playedModifier = m;

        if (source == Source::left)
        {
            play (section->left[(size_t) root][(size_t) m], chordVelocity, sample, sink);
            return;
        }

        if (const int span = c.playing ? c.map.spanAt (c.songBeat) : -1; span >= 0)
        {
            const auto& s = c.map.spans[(size_t) span];
            play (s.variants[(size_t) m], s.velocity, sample, sink);
            source = Source::loop;
            root = -1;
            return;
        }

        root = lastRoot >= 0 ? lastRoot : section->tonic;
        play (c.map.hasTarget ? c.map.target[(size_t) m] : section->left[(size_t) root][(size_t) m], velocity, sample, sink);
        source = Source::target;

        if (c.map.hasTarget)
            root = -1;
    }

    template <typename Sink>
    void noteOff (int note, int sample, Sink&& sink)
    {
        if (note < 0 || note > 127)
            return;

        if (left[(size_t) note])
        {
            left.reset ((size_t) note);

            if (source == Source::left && left.none() && ! pedalDown)
                release (sample, sink);
        }
        else if (note == modifierKey)
        {
            modifier = modifierKey = -1;

            if ((source == Source::target || source == Source::loop) && ! pedalDown)
                release (sample, sink);
        }
    }

    template <typename Sink>
    void pedal (bool down, int sample, Sink&& sink)
    {
        pedalDown = down;

        if (down)
            return;

        if ((source == Source::left && left.none()) || ((source == Source::target || source == Source::loop) && modifier < 0))
            release (sample, sink);
    }

    template <typename Sink>
    void allOff (int sample, Sink&& sink)
    {
        left.reset();
        modifier = modifierKey = -1;
        pedalDown = false;
        release (sample, sink);
    }

    bool isSounding() const { return sounding.size > 0; }
    Source getSource() const { return source; }
    /** Pitch class of the left key that gave the chord, or -1 (the selected chord, or the loop's). */
    int getRoot() const { return source == Source::none ? -1 : root; }
    int getModifier() const { return source == Source::none ? -1 : playedModifier; }

private:
    template <typename Sink>
    void play (const KeyChord& chord, float velocity, int sample, Sink&& sink)
    {
        silence (sample, sink);
        sounding = chord;

        for (int i = 0; i < chord.size; ++i)
            sink.noteOn (chord.notes[(size_t) i], velocity, sample);
    }

    template <typename Sink>
    void silence (int sample, Sink&& sink)
    {
        for (int i = 0; i < sounding.size; ++i)
            sink.noteOff (sounding.notes[(size_t) i], sample);

        sounding.size = 0;
    }

    template <typename Sink>
    void release (int sample, Sink&& sink)
    {
        silence (sample, sink);
        source = Source::none;
    }

    std::bitset<128> left;               // keys of the left hand held down
    int modifier = -1, modifierKey = -1; // the right hand's key held down
    int lastRoot = -1;
    KeyChord sounding;
    Source source = Source::none;
    int root = -1, playedModifier = 0;
    float chordVelocity = 0.7f;
    bool pedalDown = false;
};
