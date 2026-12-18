#include "Song.h"

Playback Playback::fromVar (const juce::var& v)
{
    Playback p;
    p.mode = v["mode"].toString() == "song" ? Mode::song : Mode::section;
    p.section = std::max (0, (int) v["section"]);
    p.follow = v.getProperty ("follow", true);
    p.repeatSong = v.getProperty ("repeat", true);
    p.piano = v.getProperty ("piano", true);
    return p;
}

juce::var Playback::toVar() const
{
    auto* o = new juce::DynamicObject();
    o->setProperty ("mode", mode == Mode::song ? "song" : "section");
    o->setProperty ("section", section);
    o->setProperty ("follow", follow);
    o->setProperty ("repeat", repeatSong);
    o->setProperty ("piano", piano);
    return o;
}

juce::String SavedState::toJson() const
{
    auto* o = new juce::DynamicObject();
    const juce::var root (o);
    o->setProperty ("format", "bullfinch-state");
    o->setProperty ("version", formatVersion);
    o->setProperty ("song", song);
    o->setProperty ("sequence", sequence);
    o->setProperty ("playback", playback.toVar());
    o->setProperty ("editorWidth", editorWidth);
    o->setProperty ("editorHeight", editorHeight);
    return juce::JSON::toString (root, true);
}

std::optional<SavedState> SavedState::fromJson (const juce::String& text)
{
    const auto root = juce::JSON::parse (text);

    if (root["format"].toString() != "bullfinch-state" || (int) root["version"] > formatVersion)
        return std::nullopt;

    SavedState s;
    s.song = root["song"].toString();
    s.sequence = root["sequence"];
    s.playback = Playback::fromVar (root["playback"]);
    s.editorWidth = root.getProperty ("editorWidth", s.editorWidth);
    s.editorHeight = root.getProperty ("editorHeight", s.editorHeight);
    return s;
}

Sequence sequenceFromVar (const juce::var& v)
{
    Sequence seq;

    if (const auto* events = v["events"].getArray())
    {
        for (const auto& item : *events)
        {
            ChordEvent e;
            e.start = item["start"];
            e.beats = item["beats"];

            if (const auto* notes = item["notes"].getArray())
                for (const auto& note : *notes)
                    e.add (note);

            if (e.beats > 0)
                seq.events.push_back (e);
        }
    }

    if (const auto* sections = v["sections"].getArray())
        for (const auto& item : *sections)
            seq.sections.push_back ({ item["start"], item["beats"] });

    return seq;
}

juce::File writeMidiFile (const juce::var& source, int section, const juce::File& folder)
{
    constexpr int ticksPerBeat = 960;
    const auto seq = sequenceFromVar (source);
    const auto range = section < 0 ? seq.whole() : seq.section (section);
    const auto name = section < 0 ? juce::String ("Song") : source["sections"][section]["name"].toString();

    juce::MidiMessageSequence track;
    track.addEvent (juce::MidiMessage::textMetaEvent (3, name));
    track.addEvent (juce::MidiMessage::timeSignatureMetaEvent (4, 4));

    for (const auto& e : seq.events)
    {
        if (e.start < range.start || e.start >= range.start + range.beats)
            continue;

        const double on = (e.start - range.start) * ticksPerBeat, off = on + e.beats * ticksPerBeat;

        for (int i = 0; i < e.numNotes; ++i)
        {
            track.addEvent (juce::MidiMessage::noteOn (1, e.notes[(size_t) i], (juce::uint8) 90), on);
            track.addEvent (juce::MidiMessage::noteOff (1, e.notes[(size_t) i]), off);
        }
    }

    juce::MidiFile midi;
    midi.setTicksPerQuarterNote (ticksPerBeat);
    midi.addTrack (track);

    folder.createDirectory();
    const auto file = folder.getChildFile (juce::File::createLegalFileName ("Bullfinch - " + name) + ".mid");
    file.deleteFile();

    if (juce::FileOutputStream out (file); out.openedOk() && midi.writeTo (out, 0))
        return file;

    return {};
}
