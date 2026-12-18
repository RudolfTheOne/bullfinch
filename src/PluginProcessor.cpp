#include "PluginProcessor.h"
#include "PluginEditor.h"

namespace
{
constexpr float playVelocity = 0.7f;
constexpr double strumSeconds = 0.008, auditionStrumSeconds = 0.012;
}

BullfinchProcessor::BullfinchProcessor()
    : AudioProcessor (BusesProperties().withOutput ("Output", juce::AudioChannelSet::stereo(), true))
{
}

bool BullfinchProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    const auto out = layouts.getMainOutputChannelSet();
    return out == juce::AudioChannelSet::stereo() || out == juce::AudioChannelSet::mono();
}

void BullfinchProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    piano.prepare (sampleRate, samplesPerBlock);
}

//==============================================================================
/** Sends chords to the MIDI output and, with a light strum, to the piano. */
struct BullfinchProcessor::ChordSink
{
    BullfinchProcessor& owner;
    juce::MidiBuffer& midi;
    Source source;

    void chordOn (const ChordEvent& e, int sample)
    {
        const auto strum = strumSeconds * owner.getSampleRate();

        for (int i = 0; i < e.numNotes; ++i)
        {
            const int note = e.notes[(size_t) i];
            midi.addEvent (juce::MidiMessage::noteOn (1, note, playVelocity), sample);

            if (owner.pianoOn)
                owner.queue ({ sample, source, note, playVelocity, (int) (i * strum), true });
        }
    }

    void chordOff (const ChordEvent& e, int sample)
    {
        for (int i = 0; i < e.numNotes; ++i)
        {
            const int note = e.notes[(size_t) i];
            midi.addEvent (juce::MidiMessage::noteOff (1, note), sample);
            owner.queue ({ sample, source, note, 0, 0, false });
        }
    }
};

/** Keeps the list ordered by time; events at the same sample stay in the order they were queued. */
void BullfinchProcessor::queue (PianoEvent e)
{
    if (numPianoEvents == (int) pianoEvents.size())
        return;

    int i = numPianoEvents++;
    for (; i > 0 && pianoEvents[(size_t) i - 1].sample > e.sample; --i)
        pianoEvents[(size_t) i] = pianoEvents[(size_t) i - 1];

    pianoEvents[(size_t) i] = e;
}

void BullfinchProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;
    const int numSamples = buffer.getNumSamples();
    midi.clear();
    numPianoEvents = 0;

    const auto transport = readTransport();
    uiHostBpm = transport.bpm;
    uiHostPlaying = transport.playing;

    // Preview first: when the transport takes over, its notes must end before the song's begin.
    processPreview (transport, midi, numSamples);
    processFollow (transport, midi, numSamples);
    processAudition (numSamples);

    int done = 0;
    for (int i = 0; i < numPianoEvents; ++i)
    {
        const auto& e = pianoEvents[(size_t) i];
        piano.render (buffer, done, e.sample - done);
        done = e.sample;

        if (e.on)
            piano.noteOn (e.source, e.note, e.velocity, e.delay);
        else
            piano.noteOff (e.source, e.note);
    }
    piano.render (buffer, done, numSamples - done);
}

BullfinchProcessor::Transport BullfinchProcessor::readTransport() const
{
    Transport t;
    juce::Optional<juce::AudioPlayHead::PositionInfo> position;

    if (auto* playHead = getPlayHead())
        position = playHead->getPosition();

    if (! position)
        return t;

    const auto beat = position->getPpqPosition();
    t.bpm = position->getBpm().orFallback (0.0);
    t.beat = beat.orFallback (0.0);
    t.playing = position->getIsPlaying() && beat && t.bpm > 0;

    if (const auto loop = position->getLoopPoints(); loop && position->getIsLooping())
    {
        t.looping = loop->ppqEnd > loop->ppqStart;
        t.loopStart = loop->ppqStart;
        t.loopEnd = loop->ppqEnd;
    }

    return t;
}

void BullfinchProcessor::processFollow (const Transport& transport, juce::MidiBuffer& midi, int numSamples)
{
    const auto& song = songHandoff.acquire();
    const bool playsSong = wholeSong, loops = ! playsSong || repeatSong;
    const auto range = playsSong ? song.whole() : song.section (followedSection);
    ChordSink sink { *this, midi, followSource };

    if (! transport.playing || ! follow || range.beats <= 0)
    {
        followPlayer.stop (sink, 0);
        uiSongBeat = -1;
        return;
    }

    const double beatsPerSample = transport.bpm / (60.0 * getSampleRate());
    int untilJump = numSamples;

    // Some hosts jump back to the start of their loop in the middle of a block.
    if (transport.looping && transport.beat < transport.loopEnd)
        untilJump = (int) std::min ((double) numSamples, std::ceil ((transport.loopEnd - transport.beat) / beatsPerSample - 1.0e-6));

    followPlayer.process (song, range, loops, transport.beat, beatsPerSample, 0, untilJump, sink);

    if (untilJump < numSamples)
        followPlayer.process (song, range, loops, transport.loopStart, beatsPerSample, untilJump, numSamples - untilJump, sink);

    const bool outside = transport.beat < 0 || (! loops && transport.beat >= range.beats);
    uiSongBeat = outside ? -1.0 : range.start + std::fmod (transport.beat, range.beats);
}

void BullfinchProcessor::processPreview (const Transport& transport, juce::MidiBuffer& midi, int numSamples)
{
    const auto& preview = previewHandoff.acquire();
    ChordSink sink { *this, midi, previewSource };

    if (preview.id != playingPreview)
    {
        previewPlayer.stop (sink, 0);
        playingPreview = preview.id;
        previewBeat = 0;
        previewRunning = ! preview.sequence.events.empty();
    }

    const auto range = preview.sequence.whole();
    const bool hostTakesOver = transport.playing && follow;

    if (previewRunning && (hostTakesOver || (! preview.loop && previewBeat >= range.beats)))
    {
        previewPlayer.stop (sink, 0);
        previewRunning = false;
    }

    if (previewRunning)
    {
        const double bpm = transport.bpm > 0 ? transport.bpm : previewBpm.load();
        const double beatsPerSample = bpm / (60.0 * getSampleRate());
        previewPlayer.process (preview.sequence, range, preview.loop, previewBeat, beatsPerSample, 0, numSamples, sink);
        previewBeat += numSamples * beatsPerSample;
        uiPreviewBeat = preview.loop ? std::fmod (previewBeat, range.beats) : previewBeat;
    }

    uiPreviewPlaying = previewRunning;
    uiPreviewId = playingPreview;
}

void BullfinchProcessor::releaseAudition (int sample)
{
    for (int i = 0; i < auditionChord.numNotes; ++i)
        queue ({ sample, auditionSource, auditionChord.notes[(size_t) i], 0, 0, false });

    auditionChord.numNotes = 0;
}

void BullfinchProcessor::processAudition (int numSamples)
{
    const auto& audition = auditionHandoff.acquire();

    if (audition.id != playingAudition)
    {
        releaseAudition (0);
        playingAudition = audition.id;
        auditionTime = 0;
        auditionStep = -1;
    }

    const double sampleRate = getSampleRate(), blockEnd = auditionTime + numSamples / sampleRate;
    const auto sampleAt = [&] (double seconds) { return juce::jlimit (0, numSamples - 1, juce::roundToInt ((seconds - auditionTime) * sampleRate)); };

    for (;;)
    {
        const int next = auditionStep + 1;
        const double nextStart = next < audition.numSteps ? audition.steps[(size_t) next].startSeconds : std::numeric_limits<double>::max();

        if (auditionChord.numNotes > 0)
        {
            const auto& current = audition.steps[(size_t) auditionStep];
            const double end = std::min (current.startSeconds + current.seconds, nextStart);

            if (end >= blockEnd)
                break;

            releaseAudition (sampleAt (end));
        }

        if (nextStart >= blockEnd)
            break;

        auditionStep = next;
        auditionChord = audition.steps[(size_t) next].chord;

        for (int i = 0; i < auditionChord.numNotes; ++i)
            queue ({ sampleAt (nextStart), auditionSource, auditionChord.notes[(size_t) i], audition.velocity,
                     (int) (i * auditionStrumSeconds * sampleRate), true });
    }

    auditionTime = blockEnd;
}

//==============================================================================
void BullfinchProcessor::audition (const std::vector<AuditionStep>& steps, float velocity)
{
    auto next = std::make_unique<Audition>();
    next->id = ++lastAuditionRequest;
    next->velocity = velocity;

    for (const auto& step : steps)
        if (next->numSteps < Audition::maxSteps)
            next->steps[(size_t) next->numSteps++] = step;

    auditionHandoff.publish (std::move (next));
}

void BullfinchProcessor::startPreview (Sequence sequence, double bpm, bool loop, int id)
{
    audition ({}, 0);
    previewBpm = bpm;
    lastPreviewRequest = id;
    previewHandoff.publish (std::make_unique<Preview> (Preview { std::move (sequence), loop, id }));
}

void BullfinchProcessor::stopPreview()
{
    previewHandoff.publish (std::make_unique<Preview> (Preview { {}, false, -lastPreviewRequest }));
}

BullfinchProcessor::Position BullfinchProcessor::getPosition() const
{
    return { uiHostPlaying, uiPreviewPlaying, uiHostBpm, uiSongBeat, uiPreviewBeat, uiPreviewId };
}

//==============================================================================
SavedState BullfinchProcessor::getSavedState() const
{
    const juce::ScopedLock guard (stateLock);
    return state;
}

void BullfinchProcessor::setSong (const juce::String& json, const juce::var& sequence)
{
    bool edited = false;
    {
        const juce::ScopedLock guard (stateLock);
        edited = state.song.isNotEmpty() && state.song != json;
        state.song = json;
        state.sequence = sequence;
    }

    songHandoff.publish (std::make_unique<Sequence> (sequenceFromVar (sequence)));

    if (edited)
        updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));
}

void BullfinchProcessor::setPlayback (Playback playback)
{
    {
        const juce::ScopedLock guard (stateLock);
        state.playback = playback;
    }

    wholeSong = playback.mode == Playback::Mode::song;
    followedSection = playback.section;
    follow = playback.follow;
    repeatSong = playback.repeatSong;
    pianoOn = playback.piano;
}

void BullfinchProcessor::setEditorSize (int width, int height)
{
    const juce::ScopedLock guard (stateLock);
    state.editorWidth = width;
    state.editorHeight = height;
}

void BullfinchProcessor::getStateInformation (juce::MemoryBlock& dest)
{
    const auto json = getSavedState().toJson();
    dest.replaceAll (json.toRawUTF8(), json.getNumBytesAsUTF8());
}

void BullfinchProcessor::setStateInformation (const void* data, int size)
{
    const auto loaded = SavedState::fromJson (juce::String::fromUTF8 (static_cast<const char*> (data), size));

    if (! loaded)
        return;

    {
        const juce::ScopedLock guard (stateLock);
        state = *loaded;
    }

    songHandoff.publish (std::make_unique<Sequence> (sequenceFromVar (loaded->sequence)));
    setPlayback (loaded->playback);
    sendChangeMessage();
}

juce::AudioProcessorEditor* BullfinchProcessor::createEditor()
{
    return new BullfinchEditor (*this);
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new BullfinchProcessor();
}
