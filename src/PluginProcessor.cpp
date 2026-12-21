#include "PluginProcessor.h"
#include "PluginEditor.h"

namespace
{
constexpr double strumSeconds = 0.008;

juce::File defaultSettingsFolder()
{
    auto folder = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory);
   #if JUCE_MAC
    folder = folder.getChildFile ("Application Support");
   #endif
    return folder.getChildFile ("Bullfinch");
}
}

BullfinchProcessor::BullfinchProcessor()
    : AudioProcessor (BusesProperties().withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
      settingsFolder (defaultSettingsFolder())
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
    keyboardOut.ensureSize (4096);
}

void BullfinchProcessor::reset()
{
    piano.reset();
    pedalDown = false;
    heldByPedal.reset();
    passedOn.reset();
    pedalPassedOn.reset();
}

//==============================================================================
/** Sends notes to the MIDI output and the piano, which strums notes struck together. */
struct BullfinchProcessor::NoteSink
{
    BullfinchProcessor& owner;
    juce::MidiBuffer& midi;
    Source source;
    int lastSample = -1, strummed = 0;

    void noteOn (const NoteEvent& n, int sample)
    {
        strummed = sample == lastSample ? strummed + 1 : 0;
        lastSample = sample;

        if (source != auditionSource)
            midi.addEvent (juce::MidiMessage::noteOn (1, n.note, n.velocity), sample);

        if (source == auditionSource || owner.pianoOn)
            owner.queue ({ sample, source, n.note, n.velocity, (int) (strummed * strumSeconds * owner.getSampleRate()), true });
    }

    void noteOff (const NoteEvent& n, int sample)
    {
        if (source != auditionSource)
            midi.addEvent (juce::MidiMessage::noteOff (1, n.note), sample);

        owner.queue ({ sample, source, n.note, 0, 0, false });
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
    numPianoEvents = 0;
    keyboardOut.clear();

    if (numSamples > 0)
        processKeyboard (midi, numSamples);

    midi.swapWith (keyboardOut);

    if (numSamples == 0 || buffer.getNumChannels() == 0 || getSampleRate() <= 0)
        return;

    const auto transport = readTransport();
    uiHostBpm = transport.bpm;
    uiHostPlaying = transport.playing;

    // Preview first: when the transport takes over, its notes must end before the song's begin.
    processPreview (transport, midi, numSamples);
    processFollow (transport, midi, numSamples);
    processAudition (midi, numSamples);

    piano.render (buffer, { pianoEvents.data(), (size_t) numPianoEvents });
}

BullfinchProcessor::Transport BullfinchProcessor::readTransport() const
{
    Transport t;
    juce::Optional<juce::AudioPlayHead::PositionInfo> position;

    if (auto* head = getPlayHead())
        position = head->getPosition();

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
    NoteSink sink { *this, midi, followSource };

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
    NoteSink sink { *this, midi, previewSource };

    if (preview.request != playingPreview)
    {
        previewPlayer.stop (sink, 0);
        playingPreview = preview.request;
        playingPreviewId = preview.id;
        previewBeat = 0;
        previewRunning = ! preview.sequence.notes.empty();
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
    uiPreviewId = playingPreviewId;
}

void BullfinchProcessor::processAudition (juce::MidiBuffer& unused, int numSamples)
{
    const auto& audition = auditionHandoff.acquire();
    NoteSink sink { *this, unused, auditionSource };

    if (audition.id != playingAudition)
    {
        auditionPlayer.stop (sink, 0);
        playingAudition = audition.id;
        auditionBeat = 0;
    }

    const double beatsPerSample = audition.bpm / (60.0 * getSampleRate());
    auditionPlayer.process (audition.sequence, audition.sequence.whole(), false, auditionBeat, beatsPerSample, 0, numSamples, sink);
    auditionBeat += numSamples * beatsPerSample;
}

void BullfinchProcessor::processKeyboard (const juce::MidiBuffer& midi, int numSamples)
{
    const bool toPiano = pianoOn;

    if (toPiano)
        endPassedOn();

    for (const auto metadata : midi)
    {
        const auto message = metadata.getMessage();
        const int sample = juce::jlimit (0, numSamples - 1, metadata.samplePosition);
        const int channel = juce::jlimit (1, 16, message.getChannel());
        const auto key = (size_t) ((channel - 1) * 128 + (message.isNoteOnOrOff() ? message.getNoteNumber() : 0));
        const auto release = [&] (int note) { queue ({ sample, keyboardSource, note, 0, 0, false }); };
        const auto releasePedal = [&]
        {
            for (int note = 0; note < 128; ++note)
                if (heldByPedal[(size_t) note])
                    release (note);

            heldByPedal.reset();
            pedalDown = false;
        };

        if (message.isNoteOff() && passedOn[key])
        {
            keyboardOut.addEvent (message, sample);
            passedOn.reset (key);
            continue;
        }

        if (! toPiano && message.getChannel() > 0 && ! message.isNoteOff())
        {
            keyboardOut.addEvent (message, sample);

            if (message.isNoteOn())
            {
                passedOn.set (key);
                continue;
            }

            if (message.isSustainPedalOn())
                pedalPassedOn.set ((size_t) channel - 1);
            else if (message.isSustainPedalOff())
                pedalPassedOn.reset ((size_t) channel - 1);
            else if (message.isAllNotesOff() || message.isAllSoundOff())
                for (int note = 0; note < 128; ++note)
                    passedOn.reset ((size_t) ((channel - 1) * 128 + note));
        }

        if (message.isNoteOn())
        {
            heldByPedal.reset ((size_t) message.getNoteNumber());
            queue ({ sample, keyboardSource, message.getNoteNumber(), message.getFloatVelocity(), 0, true });
        }
        else if (message.isNoteOff())
        {
            if (pedalDown)
                heldByPedal.set ((size_t) message.getNoteNumber());
            else
                release (message.getNoteNumber());
        }
        else if (message.isSustainPedalOn())
        {
            pedalDown = true;
        }
        else if (message.isSustainPedalOff())
        {
            releasePedal();
        }
        else if (message.isAllNotesOff() || message.isAllSoundOff())
        {
            heldByPedal.set();
            releasePedal();
        }
    }
}

void BullfinchProcessor::endPassedOn()
{
    for (int channel = 1; channel <= 16; ++channel)
    {
        for (int note = 0; note < 128; ++note)
            if (passedOn[(size_t) ((channel - 1) * 128 + note)])
                keyboardOut.addEvent (juce::MidiMessage::noteOff (channel, note), 0);

        if (pedalPassedOn[(size_t) channel - 1])
            keyboardOut.addEvent (juce::MidiMessage::controllerEvent (channel, 64, 0), 0);
    }

    passedOn.reset();
    pedalPassedOn.reset();
}

//==============================================================================
void BullfinchProcessor::audition (Sequence sequence, double bpm)
{
    auditionHandoff.publish (std::make_unique<Audition> (Audition { std::move (sequence), playableTempo (bpm), ++lastAuditionRequest }));
}

void BullfinchProcessor::startPreview (Sequence sequence, double bpm, bool loop, int id)
{
    audition ({}, 120);
    setPreviewTempo (bpm);
    previewHandoff.publish (std::make_unique<Preview> (Preview { std::move (sequence), loop, id, ++lastPreviewRequest }));
}

void BullfinchProcessor::stopPreview()
{
    previewHandoff.publish (std::make_unique<Preview> (Preview { {}, false, 0, ++lastPreviewRequest }));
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

void BullfinchProcessor::setSong (const juce::String& json, const juce::var& sequence, bool edited)
{
    {
        const juce::ScopedLock guard (stateLock);
        edited = edited && state.song != json;
        state.song = json;
        state.sequence = sequence;
    }

    songHandoff.publish (std::make_unique<Sequence> (sequenceFromVar (sequence)));

    if (! edited)
        return;

    settingsFolder.createDirectory();
    settingsFolder.getChildFile ("last-song.json").replaceWithText (json);
    updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));
}

void BullfinchProcessor::setPlayback (Playback playback)
{
    const juce::ScopedLock guard (stateLock);
    state.playback = playback;
    wholeSong = playback.mode == Playback::Mode::song;
    followedSection = playback.section;
    follow = playback.follow;
    repeatSong = playback.repeatSong;
    pianoOn = playback.piano;
}

void BullfinchProcessor::choosePlayback (Playback playback)
{
    auto before = getSavedState().playback;
    setPlayback (playback);
    before.section = playback.section;    // looking at another section does not change the project

    if (! (before == playback))
        updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));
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
