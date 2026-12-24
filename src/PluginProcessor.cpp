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
    instrument.prepare (sampleRate, samplesPerBlock);
    instrument.load (sound);
    keyboardOut.ensureSize (4096);
}

void BullfinchProcessor::reset()
{
    instrument.reset();
    pedalDown = false;
    heldByPedal.reset();
    passedOn.reset();
    pedalPassedOn.reset();
    keyShift.reset();
    keysHeld.reset();
    followSounding.reset();
    loopOverride = false;
    chords = {};
}

//==============================================================================
/** Sends notes to the MIDI output and the built-in sound, which strums notes struck together. */
struct BullfinchProcessor::NoteSink
{
    BullfinchProcessor& owner;
    juce::MidiBuffer& midi;
    Source source;
    int lastSample = -1, strummed = 0;

    void noteOn (const NoteEvent& n, int sample)
    {
        if (source == followSource)
        {
            if (owner.loopSilenced (n))
                return;

            owner.followSounding.set ((size_t) n.note);
        }

        strummed = sample == lastSample ? strummed + 1 : 0;
        lastSample = sample;

        if (source != auditionSource)
            midi.addEvent (juce::MidiMessage::noteOn (1, n.note, n.velocity), sample);

        if (source == auditionSource || owner.soundOn)
            owner.queue ({ sample, source, n.note, n.velocity, (int) (strummed * strumSeconds * owner.getSampleRate()), true });
    }

    void noteOff (const NoteEvent& n, int sample)
    {
        if (source == followSource)
        {
            if (! owner.followSounding[(size_t) n.note])
                return;

            owner.followSounding.reset ((size_t) n.note);
        }

        if (source != auditionSource)
            midi.addEvent (juce::MidiMessage::noteOff (1, n.note), sample);

        owner.queue ({ sample, source, n.note, 0, 0, false });
    }
};

/** Chords of the keyboard assistant: sent as MIDI and played with the built-in sound, like the song's own. */
struct BullfinchProcessor::ChordSink
{
    BullfinchProcessor& owner;
    int lastSample = -1, strummed = 0;

    void noteOn (int note, float velocity, int sample)
    {
        owner.silenceLoop (sample);
        strummed = sample == lastSample ? strummed + 1 : 0;
        lastSample = sample;
        owner.keyboardOut.addEvent (juce::MidiMessage::noteOn (1, note, velocity), sample);

        if (owner.soundOn)
            owner.queue ({ sample, chordSource, note, velocity, (int) (strummed * strumSeconds * owner.getSampleRate()), true });
    }

    void noteOff (int note, int sample)
    {
        owner.keyboardOut.addEvent (juce::MidiMessage::noteOff (1, note), sample);
        owner.queue ({ sample, chordSource, note, 0, 0, false });
    }
};

/** Keeps the list ordered by time; events at the same sample stay in the order they were queued. */
void BullfinchProcessor::queue (SoundEvent e)
{
    if (numSoundEvents == (int) soundEvents.size())
        return;

    int i = numSoundEvents++;
    for (; i > 0 && soundEvents[(size_t) i - 1].sample > e.sample; --i)
        soundEvents[(size_t) i] = soundEvents[(size_t) i - 1];

    soundEvents[(size_t) i] = e;
}

void BullfinchProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;
    const int numSamples = buffer.getNumSamples();
    numSoundEvents = 0;
    keyboardOut.clear();
    const auto transport = readTransport();

    if (numSamples > 0)
        processKeyboard (midi, transport, numSamples);

    midi.swapWith (keyboardOut);

    if (numSamples == 0 || buffer.getNumChannels() == 0 || getSampleRate() <= 0)
        return;

    uiHostBpm = transport.bpm;
    uiHostPlaying = transport.playing;

    // Preview first: when the transport takes over, its notes must end before the song's begin.
    processPreview (transport, midi, numSamples);
    processFollow (transport, midi, numSamples);
    processAudition (midi, numSamples);

    // Rendering offline is as fast as the computer allows, so there the first note would not wait for its sound.
    if (isNonRealtime() && ! instrument.isLoaded (sound))
        instrument.waitUntilLoaded (sound);

    instrument.render (buffer, { soundEvents.data(), (size_t) numSoundEvents }, sound);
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

void BullfinchProcessor::processKeyboard (const juce::MidiBuffer& midi, const Transport& transport, int numSamples)
{
    const auto& map = keyboardHandoff.acquire();
    blockKeyboard = &map;
    const bool assist = map.compiled && map.mode == KeyboardMap::Mode::assist;

    blockFollowing = transport.playing && follow;

    if (! blockFollowing)
        loopOverride = false;

    if (soundOn || assist)
        endPassedOn();

    if (! assist && chords.isSounding())
    {
        ChordSink sink { *this };
        chords.allOff (0, sink);
    }

    {
        const juce::SpinLock::ScopedTryLockType guard (windowKeyLock);

        if (guard.isLocked())
        {
            const auto scope = windowKeys.read (windowKeys.getNumReady());
            scope.forEach ([&] (int index)
            {
                const auto [note, velocity] = windowKeyData[(size_t) index];
                processKey (velocity > 0 ? juce::MidiMessage::noteOn (1, note, velocity) : juce::MidiMessage::noteOff (1, note), 0, map, transport);
            });
        }
    }

    for (const auto metadata : midi)
        processKey (metadata.getMessage(), juce::jlimit (0, numSamples - 1, metadata.samplePosition), map, transport);

    for (size_t word = 0; word < uiKeysHeld.size(); ++word)
    {
        juce::uint32 bits = 0;
        for (size_t bit = 0; bit < 32; ++bit)
            bits |= keysHeld[word * 32 + bit] ? (1u << bit) : 0u;
        uiKeysHeld[word] = bits;
    }

    uiChordRoot = chords.getRoot();
    uiChordModifier = chords.getModifier();
    uiChordSource = (int) chords.getSource();
}

void BullfinchProcessor::processKey (const juce::MidiMessage& incoming, int sample, const KeyboardMap& map, const Transport& transport)
{
    auto message = incoming;
    const int channel = juce::jlimit (1, 16, message.getChannel());

    if (message.isNoteOn())
    {
        keysHeld.set ((size_t) message.getNoteNumber());
        ++uiStrikes;
    }
    else if (message.isNoteOff())
    {
        keysHeld.reset ((size_t) message.getNoteNumber());
    }
    else if (message.isAllNotesOff() || message.isAllSoundOff())
    {
        keysHeld.reset();
    }

    if (map.compiled && map.mode == KeyboardMap::Mode::assist && message.getChannel() > 0)
    {
        int section = followedSection;

        if (const double beat = uiSongBeat; wholeSong && beat >= 0)
        {
            const auto& song = songHandoff.acquire();
            for (int i = 0; i < (int) song.sections.size(); ++i)
                if (beat >= song.sections[(size_t) i].start && beat < song.sections[(size_t) i].start + song.sections[(size_t) i].beats)
                    section = i;
        }

        const ChordKeyboard::Context context { map, section, transport.playing && follow, uiSongBeat };
        ChordSink sink { *this };

        if (message.isNoteOn())
            chords.noteOn (context, message.getNoteNumber(), message.getFloatVelocity(), sample, sink);
        else if (message.isNoteOff())
            chords.noteOff (message.getNoteNumber(), sample, sink);
        else if (message.isSustainPedalOn() || message.isSustainPedalOff())
            chords.pedal (message.isSustainPedalOn(), sample, sink);
        else if (message.isAllNotesOff() || message.isAllSoundOff())
            chords.allOff (sample, sink);

        if (loopOverride && overrideSpan == -2 && ! chords.isSounding())
            overrideSpan = map.spanAt (uiSongBeat);

        return;
    }

    // "Stay in key" on an ordinary keyboard: a key outside the key plays the scale note below it.
    if (message.isNoteOnOrOff() && message.getChannel() > 0)
    {
        const auto key = (size_t) ((channel - 1) * 128 + message.getNoteNumber());
        const auto* section = map.section (followedSection);

        if (message.isNoteOn())
            keyShift[key] = section != nullptr && message.getNoteNumber() > 0 && section->snap[(size_t) (message.getNoteNumber() % 12)] < 0;

        if (keyShift[key])
            message.setNoteNumber (message.getNoteNumber() - 1);

        if (message.isNoteOff())
            keyShift.reset (key);
    }

    const bool toSound = soundOn;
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
        return;
    }

    if (! toSound && message.getChannel() > 0 && ! message.isNoteOff())
    {
        keyboardOut.addEvent (message, sample);

        if (message.isNoteOn())
        {
            passedOn.set (key);
            return;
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

void BullfinchProcessor::silenceLoop (int sample)
{
    if (! blockFollowing)
        return;

    overrideSpan = -2;

    if (loopOverride)
        return;

    loopOverride = true;

    for (int note = 0; note < 128; ++note)
        if (followSounding[(size_t) note])
        {
            keyboardOut.addEvent (juce::MidiMessage::noteOff (1, note), sample);
            queue ({ sample, followSource, note, 0, 0, false });
        }

    followSounding.reset();
}

bool BullfinchProcessor::loopSilenced (const NoteEvent& n)
{
    if (! loopOverride)
        return false;

    if (chords.isSounding() || overrideSpan == -2 || blockKeyboard == nullptr)
        return true;

    const int span = blockKeyboard->spanAt (n.start);

    if (span != overrideSpan || (span >= 0 && std::abs (n.start - blockKeyboard->spans[(size_t) span].start) < 1.0e-6))
        loopOverride = false;

    return loopOverride;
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

void BullfinchProcessor::playKey (int note, float velocity)
{
    if (note < 0 || note > 127)
        return;

    const juce::SpinLock::ScopedLockType guard (windowKeyLock);
    const auto scope = windowKeys.write (1);
    scope.forEach ([&] (int index) { windowKeyData[(size_t) index] = { note, std::isfinite (velocity) ? juce::jlimit (0.0f, 1.0f, velocity) : 0.7f }; });
}

BullfinchProcessor::KeyboardState BullfinchProcessor::getKeyboardState() const
{
    KeyboardState k;
    for (size_t i = 0; i < k.held.size(); ++i)
        k.held[i] = uiKeysHeld[i];
    k.root = uiChordRoot;
    k.modifier = uiChordModifier;
    k.source = uiChordSource;
    k.strikes = uiStrikes;
    return k;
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
    soundOn = playback.piano;
    sound = playback.sound;
    instrument.load (sound);
}

void BullfinchProcessor::choosePlayback (Playback playback)
{
    auto before = getSavedState().playback;
    setPlayback (playback);
    before.section = playback.section;    // looking at another section does not change the project

    if (! (before == playback))
        updateHostDisplay (ChangeDetails().withNonParameterStateChanged (true));
}

void BullfinchProcessor::setKeyboard (const juce::var& keyboard)
{
    bool changed = false;
    {
        const juce::ScopedLock guard (stateLock);
        for (const auto* setting : { "mode", "split", "inKeyOnly" })
            changed = changed || state.keyboard[setting] != keyboard[setting];
        state.keyboard = keyboard;
    }

    keyboardHandoff.publish (std::make_unique<KeyboardMap> (keyboardFromVar (keyboard)));

    if (changed)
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
    keyboardHandoff.publish (std::make_unique<KeyboardMap> (keyboardFromVar (loaded->keyboard)));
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
