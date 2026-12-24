#include "PluginProcessor.h"
#include <iostream>

namespace
{
int failures = 0;

void check (bool ok, const juce::String& what)
{
    std::cout << (ok ? "ok    " : "FAIL  ") << what << std::endl;
    failures += ok ? 0 : 1;
}

struct FakeTransport : juce::AudioPlayHead
{
    bool playing = false, looping = false;
    double bpm = 120, ppq = 0;
    LoopPoints loop;

    juce::Optional<PositionInfo> getPosition() const override
    {
        PositionInfo p;
        p.setIsPlaying (playing);
        p.setBpm (bpm);
        p.setPpqPosition (ppq);
        p.setIsLooping (looping);
        p.setLoopPoints (loop);
        return p;
    }
};

struct Note { double sample; int pitch; bool on; };

/** Runs the plugin like a host: the position advances by whole blocks and wraps at the loop end. */
struct Rig
{
    static constexpr double sampleRate = 48000;
    BullfinchProcessor plugin;
    FakeTransport transport;
    int blockSize;
    double clock = 0;
    float peak = 0;
    bool finite = true;
    std::vector<Note> notes;
    juce::MidiBuffer keyboard;    // arrives with the next block

    explicit Rig (int size) : blockSize (size)
    {
        plugin.setSettingsFolder (juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("BullfinchTest"));
        plugin.setPlayHead (&transport);
        plugin.setRateAndBufferSizeDetails (sampleRate, size);
        plugin.setNonRealtime (true);    // these tests run faster than sounds are decoded
        plugin.prepareToPlay (sampleRate, size);
    }

    void run (double seconds)
    {
        juce::AudioBuffer<float> audio (2, blockSize);
        juce::MidiBuffer midi;

        for (const double end = clock + seconds * sampleRate; clock < end; clock += blockSize)
        {
            midi.swapWith (keyboard);
            keyboard.clear();
            plugin.processBlock (audio, midi);

            for (const auto m : midi)
                notes.push_back ({ clock + m.samplePosition, m.getMessage().getNoteNumber(), m.getMessage().isNoteOn() });

            for (int ch = 0; ch < 2; ++ch)
                for (int i = 0; i < blockSize; ++i)
                {
                    finite = finite && std::isfinite (audio.getSample (ch, i));
                    peak = std::max (peak, std::abs (audio.getSample (ch, i)));
                }

            if (transport.playing)
            {
                transport.ppq += blockSize * transport.bpm / (60 * sampleRate);
                if (transport.looping && transport.ppq >= transport.loop.ppqEnd)
                    transport.ppq -= transport.loop.ppqEnd - transport.loop.ppqStart;
            }
        }
    }

    juce::String onsets() const
    {
        juce::StringArray s;
        for (const auto& n : notes)
            if (n.on)
                s.add (juce::String (n.pitch) + "@" + juce::String (juce::roundToInt (n.sample)));
        return s.joinIntoString (" ");
    }

    bool balanced() const
    {
        std::array<int, 128> held {};
        for (const auto& n : notes)
        {
            auto& h = held[(size_t) n.pitch];
            h += n.on ? 1 : -1;
            if (h < 0 || h > 1)
                return false;
        }
        return std::all_of (held.begin(), held.end(), [] (int h) { return h == 0; });
    }
};

/** Section 0: notes 60 and 62 for a bar each. Section 1: 64 for two beats, 64 again, 65 for a bar. */
juce::var testSequence()
{
    return juce::JSON::parse (R"({
        "notes": [[0, 4, 60, 0.7], [4, 4, 62, 0.7], [8, 2, 64, 0.7], [10, 2, 64, 0.7], [12, 4, 65, 0.7]],
        "sections": [{ "name": "Verse 1", "start": 0, "beats": 8 }, { "name": "Chorus", "start": 8, "beats": 8 }] })");
}

void testFollowing (int blockSize)
{
    const juce::String label = " (block " + juce::String (blockSize) + ")";
    {
        Rig rig (blockSize);
        rig.plugin.setSong ("{}", testSequence());
        rig.transport.playing = true;
        rig.run (5.9);
        check (rig.onsets() == "60@0 62@96000 60@192000", "section loops on the beat" + label + ": " + rig.onsets());
        rig.transport.playing = false;
        rig.run (0.1);
        check (rig.balanced(), "every note ends" + label);
        check (rig.finite && rig.peak > 0.02f && rig.peak <= 1.0f, "piano sounds" + label + ", peak " + juce::String (rig.peak));
    }
    {
        Rig rig (blockSize);
        rig.plugin.setSong ("{}", testSequence());
        rig.plugin.setPlayback ({ .mode = Playback::Mode::song });
        rig.transport.playing = true;
        rig.run (9.9);
        check (rig.onsets() == "60@0 62@96000 64@192000 64@240000 65@288000 60@384000", "whole song in order, then again" + label + ": " + rig.onsets());
    }
    {
        Rig rig (blockSize);
        rig.plugin.setSong ("{}", testSequence());
        rig.plugin.setPlayback ({ .mode = Playback::Mode::song, .repeatSong = false });
        rig.transport.playing = true;
        rig.run (12);
        check (rig.onsets() == "60@0 62@96000 64@192000 64@240000 65@288000" && rig.balanced() && rig.plugin.getPosition().songBeat < 0,
               "song without repeat ends in silence" + label);
    }
    {
        Rig rig (blockSize);
        rig.plugin.setSong ("{}", testSequence());
        rig.transport.playing = true;
        rig.transport.looping = true;
        rig.transport.loop = { 0.5, 4.75 };    // ends in the middle of a block and of a chord
        rig.transport.ppq = 0.5;
        rig.run (4.0);
        check (rig.onsets() == "60@0 62@84000 60@102000 62@186000", "host loop that cuts a chord" + label + ": " + rig.onsets());
    }
    {
        Rig rig (blockSize);
        rig.plugin.setSong ("{}", testSequence());
        rig.transport.playing = true;
        for (int i = 0; i < 40; ++i)
        {
            rig.transport.bpm = 60 + 7 * (i % 11);
            rig.run (0.25);
        }
        const auto played = (size_t) std::count_if (rig.notes.begin(), rig.notes.end(), [] (const Note& n) { return n.on; });
        check (played == (size_t) std::ceil (rig.transport.ppq / 4), "tempo changes neither skip nor repeat chords" + label);
    }
}

/** A held bass under moving upper voices, some of them overlapping. */
void testPolyphony (int blockSize)
{
    Rig rig (blockSize);
    rig.plugin.setSong ("{}", juce::JSON::parse (R"({ "sections": [{ "start": 0, "beats": 4 }],
        "notes": [[0, 4, 40, 0.8], [0, 1, 60, 0.7], [1, 3, 64, 0.7], [2, 1, 60, 0.7], [2, 2, 67, 0.5]] })"));
    rig.transport.playing = true;
    rig.run (1.9);

    juce::StringArray ends;
    for (const auto& n : rig.notes)
        if (! n.on)
            ends.add (juce::String (n.pitch) + "@" + juce::String (juce::roundToInt (n.sample)));

    const juce::String label = " (block " + juce::String (blockSize) + ")";
    check (rig.onsets() == "40@0 60@0 64@24000 60@48000 67@48000", "overlapping notes start on time" + label + ": " + rig.onsets());
    check (ends.joinIntoString (" ") == "60@23625 60@71625", "each note ends on its own" + label + ": " + ends.joinIntoString (" "));
    rig.transport.playing = false;
    rig.run (0.1);
    check (rig.balanced(), "no note hangs" + label);
}

/** Grace notes and staccato plucks, as short as patterns allow (0.04 beat), with their own loudness. */
void testShortNotes (int blockSize)
{
    Rig rig (blockSize);
    rig.plugin.setSong ("{}", juce::JSON::parse (R"({ "sections": [{ "start": 0, "beats": 4 }],
        "notes": [[0, 0.04, 60, 0.35], [0.04, 0.04, 64, 0.98], [0.08, 0.04, 60, 0.5]] })"));
    rig.transport.playing = true;
    rig.run (0.5);
    check (rig.onsets() == "60@0 64@960 60@1920" && rig.balanced(), "very short notes play and end (block " + juce::String (blockSize) + "): " + rig.onsets());
}

void testPreviewAndAudition()
{
    Rig rig (256);
    rig.plugin.setSong ("{}", testSequence());
    rig.plugin.audition ({ { { 0, 0.5, 60, 0.7f } }, {} }, 60);
    rig.run (1);
    check (rig.notes.empty() && rig.peak > 0.02f, "audition sounds but sends no MIDI");

    rig.plugin.startPreview (sequenceFromVar (testSequence()), 100, false, 7);
    rig.run (1);
    check (rig.plugin.getPosition().previewPlaying && rig.notes.size() == 1, "preview plays without the transport");
    rig.transport.playing = true;
    rig.run (0.1);
    check (! rig.plugin.getPosition().previewPlaying, "the transport takes over from the preview");
    rig.plugin.setPlayback ({ .follow = false });
    rig.run (0.1);
    check (rig.balanced() && rig.plugin.getPosition().songBeat < 0, "silent when not following");
}

void testReopenedWindow()
{
    Rig rig (256);
    rig.plugin.startPreview (sequenceFromVar (testSequence()), 100, false, 1);
    rig.run (0.5);
    rig.plugin.stopPreview();
    rig.plugin.startPreview (sequenceFromVar (testSequence()), 100, false, 1);    // a new window counts from 1 again
    rig.run (0.5);
    check (rig.onsets().startsWith ("60@0 60@") && rig.plugin.getPosition().previewPlaying, "a reopened window starts its own preview: " + rig.onsets());
}

void testHostileInput()
{
    const auto seq = sequenceFromVar (juce::JSON::parse (R"({ "notes": [[4, 1, 62, 9], [0, 1, 60, -3], [1, -2, 61, 0.7], [-5, 1, 61, 0.7], [0, 1e-12, 61, 0.7], [0, 1e300, 61, 0.7], [2, 1, 400, 0.7], "x", null],
        "sections": [{ "start": 0, "beats": 8 }, { "start": -1, "beats": 1e-30 }] })"));
    check (seq.notes.size() == 2 && seq.notes[0].note == 60 && seq.notes[1].velocity <= 1.0f && seq.notes[0].velocity > 0, "only playable notes, in order");
    check (seq.sections.size() == 2 && juce::exactlyEqual (seq.sections[1].beats, 0.0), "a broken section is empty");

    Rig rig (256);
    rig.plugin.startPreview (seq, std::nan (""), true, 1);
    rig.plugin.audition (seq, -1);
    rig.run (1);
    check (rig.finite && rig.peak > 0, "a tempo that is none does no harm");

    BullfinchProcessor unprepared;
    juce::AudioBuffer<float> audio (2, 64), none (0, 64);
    juce::MidiBuffer midi;
    unprepared.setSong ("{}", testSequence());
    unprepared.processBlock (audio, midi);
    rig.plugin.processBlock (none, midi);
    check (true, "processing before preparing, or without channels, returns");
}

/** Seconds of computing for a minute of audio. */
double costOf (BullfinchProcessor& plugin)
{
    juce::AudioBuffer<float> audio (2, 256);
    juce::MidiBuffer midi;
    const auto start = juce::Time::getMillisecondCounterHiRes();
    for (int i = 0; i < 60 * 48000 / 256; ++i)
        plugin.processBlock (audio, midi);
    return (juce::Time::getMillisecondCounterHiRes() - start) / 1000;
}

void testPianoAtRest()
{
    Rig rig (256);
    rig.run (0.1);    // the recordings are decoded
    const double cost = costOf (rig.plugin);
    check (cost < 0.05, "a silent piano costs next to nothing: " + juce::String (cost * 1000 / 60, 3) + " ms per second");
    rig.plugin.audition ({ { { 0, 0.5, 60, 0.7f } }, {} }, 60);
    rig.run (0.5);
    check (rig.peak > 0.02f, "and wakes up for a note");
}

void testSameSoundEachTime()
{
    const auto render = []
    {
        Rig rig (512);
        rig.plugin.prepareToPlay (48000, 512);
        rig.plugin.audition ({ { { 0, 0.1, 60, 0.9f } }, {} }, 60);
        juce::AudioBuffer<float> audio (2, 512);
        juce::MidiBuffer midi;
        double room = 0;
        for (int block = 0; block < 60; ++block)
        {
            rig.plugin.processBlock (audio, midi);
            if (block > 45)    // the string is damped by now, what is left is the room
                room += audio.getRMSLevel (0, 0, 512);
        }
        return room;
    };
    check (render() > 1.0e-4, "the room sounds from the very first note");
}

void testPianoSwitch()
{
    Rig rig (256);
    rig.plugin.setSong ("{}", testSequence());
    Playback playback;
    playback.piano = false;
    rig.plugin.setPlayback (playback);
    rig.transport.playing = true;
    rig.run (1);
    check (rig.peak < 1.0e-6f && rig.onsets() == "60@0", "with the piano off the song is MIDI only");

    rig.plugin.audition ({ { { 0, 0.5, 60, 0.7f } }, {} }, 60);
    rig.run (0.5);
    check (rig.peak > 0.02f, "auditions still sound");
}

/** The loudest sample while running for so many seconds. */
float peakOf (Rig& rig, double seconds)
{
    rig.peak = 0;
    rig.run (seconds);
    return rig.peak;
}

void testSounds()
{
    {
        Rig rig (256);
        rig.plugin.setPlayback ({ .sound = Sound::warmKeys });
        rig.keyboard.addEvent (juce::MidiMessage::noteOn (1, 60, 0.7f), 0);
        rig.run (4);
        const float early = peakOf (rig, 6), late = (rig.run (10), peakOf (rig, 6));
        check (early > 0.02f && late > 0.7f * early && late < 1.4f * early, "warm keys last as long as the key is held: " + juce::String (early) + ", " + juce::String (late));
        rig.keyboard.addEvent (juce::MidiMessage::noteOff (1, 60), 0);
        rig.run (4.5);
        check (peakOf (rig, 0.5) < 1.0e-5f, "and end after it");
    }
    {
        Rig rig (256);
        rig.plugin.setSong ("{}", testSequence());
        rig.plugin.setPlayback ({ .sound = Sound::warmKeys });
        rig.transport.playing = true;
        rig.run (1.9);
        check (rig.onsets() == "60@0" && rig.peak > 0.02f, "warm keys send MIDI too");
    }
    {
        // A key struck with one sound and let go after changing to the other.
        Rig rig (256);
        rig.keyboard.addEvent (juce::MidiMessage::noteOn (1, 60, 0.7f), 0);
        rig.run (0.5);
        const float before = peakOf (rig, 0.1);
        rig.plugin.setPlayback ({ .sound = Sound::warmKeys });
        const float after = peakOf (rig, 0.1);
        check (after > 0.6f * before && after < 1.2f * before, "a sounding note rings on when the sound changes");
        rig.keyboard.addEvent (juce::MidiMessage::noteOn (1, 64, 0.7f), 0);
        rig.run (0.5);
        rig.keyboard.addEvent (juce::MidiMessage::noteOff (1, 60), 0);
        rig.keyboard.addEvent (juce::MidiMessage::noteOff (1, 64), 0);
        rig.run (4.5);
        check (peakOf (rig, 0.5) < 1.0e-5f, "and both end when their keys are let go");
    }
    {
        const auto audition = [] (Playback playback)
        {
            Rig rig (256);
            rig.plugin.setPlayback (playback);
            rig.plugin.audition ({ { { 0, 6, 60, 0.7f } }, {} }, 60);
            rig.run (4);
            return peakOf (rig, 1.5);
        };
        const float piano = audition ({ .piano = false }), warm = audition ({ .piano = false, .sound = Sound::warmKeys });
        check (warm > 0.02f && ! juce::approximatelyEqual (warm, piano), "MIDI only: auditions play with the sound chosen last");
    }
    {
        // Every key of the piano, softly and hard, at a few sample rates.
        bool sounds = true, clean = true;
        for (const double rate : { 44100.0, 96000.0 })
            for (const float velocity : { 0.2f, 0.45f, 1.0f })
                for (const auto sound : { Sound::piano, Sound::warmKeys })
                {
                    Instrument instrument;
                    instrument.prepare (rate, 512);
                    clean = clean && instrument.waitUntilLoaded (sound);
                    juce::AudioBuffer<float> audio (2, 4096);
                    for (int note = 21; note <= 108; ++note)
                    {
                        const std::array events { Instrument::Event { 0, 0, note, velocity, 0, true }, Instrument::Event { 4000, 0, note, 0, 0, false } };
                        instrument.render (audio, events, sound);
                        sounds = sounds && audio.getMagnitude (0, 4096) > 1.0e-4f;
                        clean = clean && audio.getMagnitude (0, 4096) < 1.0f;
                    }
                }
        check (sounds && clean, "every key sounds, softly and hard, at any sample rate");
    }
    {
        const auto old = SavedState::fromJson (R"({ "format": "bullfinch-state", "version": 1, "playback": { "piano": false } })");
        const auto older = SavedState::fromJson (R"({ "format": "bullfinch-state", "version": 1, "playback": {} })");
        check (old && ! old->playback.piano && old->playback.sound == Sound::piano && older && older->playback.piano && older->playback.sound == Sound::piano,
               "older projects open with the piano, and stay silent if they were");
    }
}

void testKeyboard()
{
    using M = juce::MidiMessage;
    Rig rig (256);
    const auto send = [&rig] (const M& message, double seconds)
    {
        rig.keyboard.addEvent (message, 10);
        rig.run (seconds);
    };
    const auto level = [&rig]
    {
        rig.peak = 0;
        rig.run (0.05);
        return rig.peak;
    };

    send (M::noteOn (3, 60, 0.8f), 0.5);
    check (level() > 0.01f, "a key played on the track sounds");
    send (M::noteOff (3, 60), 4);
    check (level() < 0.0005f, "and stops when it is let go, level " + juce::String (rig.peak));

    send (M::controllerEvent (1, 64, 127), 0.1);
    send (M::noteOn (1, 48, 0.8f), 0.2);
    send (M::noteOff (1, 48), 2);
    check (level() > 0.005f, "the pedal holds it, level " + juce::String (rig.peak));
    send (M::controllerEvent (1, 64, 0), 4);
    check (level() < 0.0005f, "until the pedal goes up");

    send (M::noteOn (1, 48, 0.8f), 0.2);
    send (M::allNotesOff (1), 4);
    check (level() < 0.0005f, "the host can end every note");

    send (M::noteOn (1, 48, 0.8f), 0.2);
    rig.plugin.setPlayback ({ .piano = false });
    send (M::noteOff (1, 48), 4);
    check (level() < 0.0005f, "a key held while the piano is turned off still ends");
    check (rig.notes.empty(), "keys on the piano are not passed on as MIDI");
    send (M::noteOn (1, 60, 0.8f), 0.2);
    check (level() < 0.0005f, "keys are silent with the piano off");
    check (rig.notes.size() == 1 && rig.notes[0].pitch == 60 && rig.notes[0].on, "and passed on as MIDI instead");
    send (M::noteOff (1, 60), 0.1);
    check (rig.notes.size() == 2 && rig.notes[1].pitch == 60 && ! rig.notes[1].on, "with their release");

    send (M::noteOn (2, 64, 0.8f), 0.1);
    rig.plugin.setPlayback ({});
    rig.run (0.1);
    check (rig.notes.size() == 4 && rig.notes[3].pitch == 64 && ! rig.notes[3].on && rig.balanced(), "a key passed on ends when the piano comes back");
    send (M::noteOff (2, 64), 0.1);
    check (rig.notes.size() == 4, "and its release is not sent twice");
}

/** A keyboard map in which the left key with pitch class p under modifier m plays 36 + p and 72 + p + m. */
juce::var keyboardMap (const juce::String& mode = "assist", bool withTarget = false)
{
    const auto variants = [] (int p)
    {
        juce::Array<juce::var> row;
        for (int m = 0; m < 7; ++m)
            row.add (juce::Array<juce::var> { 36 + p, 72 + p + m });
        return juce::var (row);
    };

    juce::Array<juce::var> left, snap, spans;
    for (int p = 0; p < 12; ++p)
    {
        left.add (variants (p));
        snap.add (juce::Array<int> { 1, 3, 6, 8, 10 }.contains (p) ? -1 : 0);
    }

    auto* section = new juce::DynamicObject();
    section->setProperty ("left", left);
    section->setProperty ("snap", snap);
    section->setProperty ("tonic", 9);

    for (int i = 0; i < 4; ++i)
    {
        auto* span = new juce::DynamicObject();
        span->setProperty ("start", i * 4);
        span->setProperty ("beats", 4);
        span->setProperty ("velocity", 0.5);
        span->setProperty ("variants", variants (i));
        spans.add (span);
    }

    auto* o = new juce::DynamicObject();
    o->setProperty ("mode", mode);
    o->setProperty ("split", 60);
    o->setProperty ("inKeyOnly", true);
    o->setProperty ("sections", juce::Array<juce::var> { section });
    o->setProperty ("spans", spans);
    o->setProperty ("target", withTarget ? variants (5) : juce::var());
    return o;
}

void testChordKeyboard()
{
    using M = juce::MidiMessage;
    Rig rig (256);
    rig.plugin.setKeyboard (keyboardMap());
    const auto send = [&rig] (const M& message, double seconds = 0.05)
    {
        rig.keyboard.addEvent (message, 10);
        rig.run (seconds);
    };
    const auto sent = [&rig]
    {
        juce::StringArray s;
        for (const auto& n : rig.notes)
            s.add ((n.on ? "+" : "-") + juce::String (n.pitch));
        rig.notes.clear();
        return s.joinIntoString (" ");
    };

    send (M::noteOn (1, 57, 0.8f), 0.3);
    check (sent() == "+45 +81" && rig.peak > 0.01f, "a left key plays the chord on its note, sent as MIDI and on the piano");
    send (M::noteOn (1, 64, 0.3f));
    check (sent() == "-45 -81 +45 +83", "a right key plays it again under its modifier");
    check (rig.plugin.getKeyboardState().root == 9 && rig.plugin.getKeyboardState().modifier == 2, "the window learns which chord sounds");
    send (M::noteOff (1, 64));
    check (sent().isEmpty(), "letting the right key go keeps the change");
    send (M::noteOn (1, 62, 0.8f));
    send (M::noteOn (1, 50, 0.8f));
    check (sent() == "-45 -83 +45 +82 -45 -82 +38 +75", "a left chord played while a modifier is held gets it too");
    send (M::noteOff (1, 62));
    send (M::noteOff (1, 57));
    check (sent().isEmpty(), "the chord sounds while a left key is still held");
    send (M::noteOff (1, 50));
    check (sent() == "-38 -75", "and ends with the last one");

    send (M::controllerEvent (1, 64, 127));
    send (M::noteOn (1, 52, 0.8f));
    send (M::noteOff (1, 52));
    check (sent() == "+40 +76", "the pedal holds a chord");
    send (M::noteOn (1, 65, 0.8f));
    check (sent() == "-40 -76 +40 +79", "and the right hand changes the chord it holds");
    send (M::controllerEvent (1, 64, 0));
    check (sent() == "-40 -79", "until the pedal goes up: the right hand changes a chord, it does not hold it");
    send (M::noteOff (1, 65));
    check (sent().isEmpty(), "so letting the right key go ends nothing more");

    send (M::noteOn (1, 61, 0.8f));
    send (M::noteOff (1, 61));
    check (sent().isEmpty(), "black keys of the right hand are silent");
    KeyboardMap split;
    split.split = 55;
    check (split.modifierOf (55) == 0 && split.modifierOf (65) == 6 && split.modifierOf (67) == 0 && split.modifierOf (56) < 0,
           "modifiers are counted in white keys from any split point");

    send (M::noteOn (1, 67, 0.8f));
    check (sent() == "+40 +80", "the right hand alone changes the last left chord");
    send (M::noteOff (1, 67));
    check (sent() == "-40 -80", "while its key is held");
    rig.plugin.setKeyboard (keyboardMap ("assist", true));
    send (M::noteOn (1, 60, 0.8f));
    send (M::noteOff (1, 60));
    check (sent() == "+41 +77 -41 -77", "or the chord selected in the window");

    rig.plugin.playKey (55, 0.8f);
    rig.run (0.05);
    rig.plugin.playKey (55, 0);
    rig.run (0.05);
    check (sent() == "+43 +79 -43 -79", "keys clicked in the window play like the keyboard");

    send (M::noteOn (1, 48, 0.8f));
    rig.plugin.setKeyboard (keyboardMap ("plain"));
    rig.run (0.05);
    check (sent() == "+36 +72 -36 -72", "a chord ends when the assistant is turned off");
    rig.plugin.setPlayback ({ .piano = false });
    send (M::noteOn (1, 61, 0.8f));
    send (M::noteOff (1, 61));
    check (sent() == "+60 -60", "an ordinary keyboard stays in key: C# plays C");
    rig.plugin.setKeyboard (juce::var());
    send (M::noteOn (1, 61, 0.8f));
    send (M::noteOff (1, 61));
    check (sent() == "+61 -61", "and without a map, as in older projects, every key plays itself");
    check (rig.balanced(), "every note ends");
}

void testKeyboardOverLoop()
{
    using M = juce::MidiMessage;
    Rig rig (256);
    rig.plugin.setSong ("{}", juce::JSON::parse (R"({
        "notes": [[0, 1, 60, 0.7], [1, 1, 60, 0.7], [2, 1, 60, 0.7], [3, 1, 60, 0.7], [4, 4, 62, 0.7], [8, 4, 64, 0.7], [12, 4, 65, 0.7]],
        "sections": [{ "name": "Verse", "start": 0, "beats": 16 }] })"));
    rig.plugin.setKeyboard (keyboardMap());
    rig.transport.playing = true;
    const auto onsets = [&rig] (double from, double to)
    {
        juce::StringArray s;
        for (const auto& n : rig.notes)
            if (n.on && n.sample >= from * Rig::sampleRate && n.sample < to * Rig::sampleRate)
                s.add (juce::String (n.pitch));
        return s.joinIntoString (" ");
    };

    rig.run (0.6);                                 // beat 1.2 of the first chord
    rig.keyboard.addEvent (M::noteOn (1, 69, 0.9f), 0);
    rig.run (0.5);
    check (onsets (0.6, 1.1) == "36 77", "the right hand alone changes the chord the loop plays: " + onsets (0.6, 1.1));
    rig.keyboard.addEvent (M::noteOff (1, 69), 0);
    rig.run (0.7);
    check (onsets (1.1, 1.8).isEmpty(), "the loop stays silent until its next chord: " + onsets (1.1, 1.8));
    rig.run (0.4);
    check (onsets (1.8, 2.2) == "62", "and comes back with it: " + onsets (1.8, 2.2));

    rig.keyboard.addEvent (M::noteOn (1, 52, 0.9f), 0);
    rig.run (2.5);
    check (onsets (2.2, 4.7) == "40 76", "a held chord takes the loop's place: " + onsets (2.2, 4.7));
    rig.keyboard.addEvent (M::noteOff (1, 52), 0);
    rig.run (2);
    check (onsets (4.7, 6.7) == "65", "which comes back with its next chord: " + onsets (4.7, 6.7));
    rig.transport.playing = false;
    rig.run (0.1);
    check (rig.balanced(), "every note of both ends");
}

void testState()
{
    Rig saved (128), restored (128);
    const juce::String song (juce::CharPointer_UTF8 ("{\"title\":\"B\xe2\x99\xad \\\"quoted\\\"\"}"));
    saved.plugin.setSong (song, testSequence());
    saved.plugin.setPlayback ({ .section = 1, .waiting = true, .repeatSong = false, .sound = Sound::warmKeys });
    saved.plugin.setEditorSize (1400, 900);
    saved.plugin.setKeyboard (keyboardMap());

    juce::MemoryBlock block;
    saved.plugin.getStateInformation (block);
    restored.plugin.setStateInformation (block.getData(), (int) block.getSize());

    const auto state = restored.plugin.getSavedState();
    check (state.song == song && state.playback.section == 1 && ! state.playback.repeatSong && state.playback.waiting && state.playback.sound == Sound::warmKeys && state.editorWidth == 1400, "state survives saving and loading");
    restored.transport.playing = true;
    restored.run (0.5);
    check (restored.onsets() == "64@0", "a restored state plays without a window");
    restored.keyboard.addEvent (juce::MidiMessage::noteOn (1, 57, 0.8f), 0);
    restored.notes.clear();
    restored.run (0.05);
    check (restored.onsets().startsWith ("45@") && restored.plugin.getSavedState().keyboard["mode"] == "assist", "and so does its keyboard");

    restored.plugin.setStateInformation ("garbage", 7);
    check (restored.plugin.getSavedState().song == song, "an unreadable state is ignored");
}

void testMidiFile()
{
    const juce::TemporaryFile folder;
    const auto file = writeMidiFile (testSequence(), 1, folder.getFile());
    juce::FileInputStream in (file);
    juce::MidiFile midi;
    check (in.openedOk() && midi.readFrom (in) && file.getFileName() == "Bullfinch - Chorus.mid", "MIDI file: " + file.getFileName());

    juce::StringArray notes;
    for (const auto* e : *midi.getTrack (0))
        if (e->message.isNoteOn())
            notes.add (juce::String (e->message.getNoteNumber()) + "@" + juce::String (e->message.getTimeStamp() / 960));
    check (notes.joinIntoString (" ") == "64@0 64@2 65@4", "MIDI file holds one section from beat 0: " + notes.joinIntoString (" "));
    folder.getFile().deleteRecursively();
}
}

int main()
{
    const juce::ScopedJuceInitialiser_GUI juce;

    for (const int blockSize : { 64, 128, 441, 512, 1024 })
    {
        testFollowing (blockSize);
        testPolyphony (blockSize);
        testShortNotes (blockSize);
    }

    testPreviewAndAudition();
    testReopenedWindow();
    testHostileInput();
    testPianoAtRest();
    testSameSoundEachTime();
    testPianoSwitch();
    testSounds();
    testKeyboard();
    testChordKeyboard();
    testKeyboardOverLoop();
    testState();
    testMidiFile();

    std::cout << (failures == 0 ? "All passed" : juce::String (failures) + " failed") << std::endl;
    return failures == 0 ? 0 : 1;
}
