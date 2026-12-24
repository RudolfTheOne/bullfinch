#include "Song.h"

Playback Playback::fromVar (const juce::var& v)
{
    Playback p;
    p.mode = v["mode"].toString() == "song" ? Mode::song : Mode::section;
    p.section = std::max (0, (int) v["section"]);
    p.follow = v.getProperty ("follow", true);
    p.waiting = v.getProperty ("waiting", false);
    p.repeatSong = v.getProperty ("repeat", true);
    p.piano = v.getProperty ("piano", true);
    p.sound = v["sound"].toString() == "warm-keys" ? Sound::warmKeys : Sound::piano;    // projects from before 0.6 name none
    return p;
}

juce::var Playback::toVar() const
{
    auto* o = new juce::DynamicObject();
    o->setProperty ("mode", mode == Mode::song ? "song" : "section");
    o->setProperty ("section", section);
    o->setProperty ("follow", follow);
    o->setProperty ("waiting", waiting);
    o->setProperty ("repeat", repeatSong);
    o->setProperty ("piano", piano);
    o->setProperty ("sound", sound == Sound::warmKeys ? "warm-keys" : "piano");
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
    o->setProperty ("keyboard", keyboard);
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
    s.keyboard = root["keyboard"];
    s.playback = Playback::fromVar (root["playback"]);
    s.editorWidth = root.getProperty ("editorWidth", s.editorWidth);
    s.editorHeight = root.getProperty ("editorHeight", s.editorHeight);
    return s;
}

/** The audio thread gets nothing else: a length of almost zero would make it loop for ages. */
static bool isRange (double start, double beats)
{
    constexpr double shortest = 1.0e-3, longest = 1.0e5;
    return start >= 0 && start <= longest && beats >= shortest && beats <= longest;
}

Sequence sequenceFromVar (const juce::var& v)
{
    Sequence seq;

    if (const auto* notes = v["notes"].getArray())
    {
        for (const auto& item : *notes)
        {
            if (item.size() < 4)
                continue;

            NoteEvent n { item[0], item[1], item[2], (float) item[3] };
            n.velocity = std::isfinite (n.velocity) ? juce::jlimit (0.01f, 1.0f, n.velocity) : 0.7f;

            if (isRange (n.start, n.beats) && n.note >= 0 && n.note < 128)
                seq.notes.push_back (n);
        }
    }

    if (const auto* sections = v["sections"].getArray())
        for (const auto& item : *sections)
        {
            const BeatRange r { item["start"], item["beats"] };
            seq.sections.push_back (isRange (r.start, r.beats) ? r : BeatRange {});
        }

    std::stable_sort (seq.notes.begin(), seq.notes.end(), [] (const auto& a, const auto& b) { return a.start < b.start; });
    return seq;
}

static KeyChord chordFromVar (const juce::var& v)
{
    KeyChord chord;

    if (const auto* notes = v.getArray())
        for (const auto& n : *notes)
            if (const int note = n; n.isInt() || n.isDouble())
                if (note >= 0 && note < 128 && chord.size < (int) chord.notes.size())
                    chord.notes[(size_t) chord.size++] = (std::uint8_t) note;

    return chord;
}

static KeyVariants variantsFromVar (const juce::var& v)
{
    KeyVariants variants;

    for (int i = 0; i < (int) variants.size(); ++i)
        variants[(size_t) i] = chordFromVar (v[i]);

    return variants;
}

KeyboardMap keyboardFromVar (const juce::var& v)
{
    KeyboardMap map;
    const auto* sections = v["sections"].getArray();

    if (sections == nullptr)
        return map;

    map.compiled = true;
    map.mode = v["mode"].toString() == "assist" ? KeyboardMap::Mode::assist : KeyboardMap::Mode::plain;
    map.split = juce::jlimit (1, 127, (int) v.getProperty ("split", 60));

    for (const auto& item : *sections)
    {
        KeyboardMap::Section section;

        for (int pc = 0; pc < 12; ++pc)
        {
            section.left[(size_t) pc] = variantsFromVar (item["left"][pc]);
            section.snap[(size_t) pc] = juce::jlimit (-2, 2, (int) item["snap"][pc]);
        }

        section.tonic = juce::jlimit (0, 11, (int) item["tonic"]);
        map.sections.push_back (section);
    }

    if (const auto* spans = v["spans"].getArray())
        for (const auto& item : *spans)
        {
            const double start = item["start"], beats = item["beats"];
            const float velocity = item.getProperty ("velocity", 0.7f);

            if (isRange (start, beats))
                map.spans.push_back ({ start, beats, variantsFromVar (item["variants"]),
                                       std::isfinite (velocity) ? juce::jlimit (0.05f, 1.0f, velocity) : 0.7f });
        }

    std::stable_sort (map.spans.begin(), map.spans.end(), [] (const auto& a, const auto& b) { return a.start < b.start; });

    map.hasTarget = v["target"].isArray();

    if (map.hasTarget)
        map.target = variantsFromVar (v["target"]);

    return map;
}

juce::File writeMidiFile (const juce::var& source, int section, const juce::File& folder)
{
    constexpr int ticksPerBeat = 960;
    const auto seq = sequenceFromVar (source);
    const auto range = section < 0 ? seq.whole() : seq.section (section);

    if (range.beats <= 0)
        return {};

    const auto name = section < 0 ? juce::String ("Song") : source["sections"][section]["name"].toString();

    juce::MidiMessageSequence track;
    track.addEvent (juce::MidiMessage::textMetaEvent (3, name));
    track.addEvent (juce::MidiMessage::timeSignatureMetaEvent (4, 4));

    for (const auto& n : seq.notes)
    {
        if (n.start < range.start || n.start >= range.start + range.beats)
            continue;

        const double on = (n.start - range.start) * ticksPerBeat;
        track.addEvent (juce::MidiMessage::noteOn (1, n.note, n.velocity), on);
        track.addEvent (juce::MidiMessage::noteOff (1, n.note), on + n.beats * ticksPerBeat);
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
