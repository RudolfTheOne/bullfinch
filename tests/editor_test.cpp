// Opens the real editor window and drives the web interface through its own elements, to check the
// connection between the page and the processor. Needs a desktop session.

#include "PluginEditor.h"
#include <iostream>

namespace
{
struct FakeTransport : juce::AudioPlayHead
{
    bool playing = false;
    double ppq = 0;

    juce::Optional<PositionInfo> getPosition() const override
    {
        PositionInfo p;
        p.setIsPlaying (playing);
        p.setBpm (133.5);
        p.setPpqPosition (ppq);
        return p;
    }
};

class EditorTest : private juce::Timer
{
public:
    EditorTest()
    {
        settings.deleteRecursively();
        settings.getChildFile ("patterns").createDirectory();
        settings.getChildFile ("patterns/mine.json").replaceWithText (R"([{ "id": "my-own", "name": "My own", "kind": "pulse", "lines": { "c": "X... x... X... x..." } }])");
        createPlugin();
        openEditor();
        startTimer (10);

        addStep ("the page loads", "!!window.__bullfinch && !document.querySelector('#followBtn').hidden");
        addStep ("the icon is shown", "document.querySelector('.brand img').naturalWidth > 0");
        addStep ("the song reaches the processor", "true", [this] { return plugin->getSavedState().song.isNotEmpty(); });
        addStep ("no tempo field: the host sets the tempo", "document.querySelector('.tempo').hidden");
        addStep ("start with the song map closed", "(() => { if (!document.querySelector('#sectionMap').hidden) document.querySelector('#mapBtn').click(); return true; })()");
        addStep ("every section and the song can be dragged as a clip", "document.querySelectorAll('#sectionMap .clip').length === window.__bullfinch.S.song.sections.length + 1 && !!document.querySelector('#viewBar .clip')");
        addStep ("the clip is as tall as the tabs next to it", "(() => { const h = q => document.querySelector(q).getBoundingClientRect().height; return Math.abs(h('#viewBar .clip') - h('.view-choice')) < 1; })()");
        addStep ("in the song map all clips stand in one line", "(() => { if (document.querySelector('#sectionMap').hidden) document.querySelector('#mapBtn').click();"
                 " return new Set([...document.querySelectorAll('#sectionMap .clip')].map(c => Math.round(c.getBoundingClientRect().top))).size === 1; })()");
        addStep ("play starts a preview", "document.querySelector('#playSec').click() || true", [this] { return plugin->getPosition().previewPlaying; });
        addStep ("the preview moves the playhead", "window.__bullfinch.S.playBeat > 0.5");
        addStep ("stop ends it", "document.querySelector('#playSec').click() || true", [this] { return ! plugin->getPosition().previewPlaying; });
        addStep ("the page knows it stopped", "!window.__bullfinch.S.play", [this] { transport.playing = true; return true; });
        addStep ("a new instance stays silent and says so", "!window.__bullfinch.S.playing && document.querySelector('#status').textContent.includes('after your first change')");
        addStep ("the first change makes it join in", "document.querySelector('#demoBtn').click() || window.__bullfinch.S.follow && !window.__bullfinch.S.waiting",
                 [this] { const auto p = plugin->getSavedState().playback; return p.follow && ! p.waiting; });
        addStep ("the page follows the transport", "window.__bullfinch.S.playing && window.__bullfinch.S.playBeat > 0.5");
        addStep ("choosing the song", "document.querySelector('#playSong').click() || true",
                 [this] { return plugin->getSavedState().playback.mode == Playback::Mode::song; });
        addStep ("an edit reaches the processor", "document.querySelector('#newBtn').click() || true",
                 [this] { return sequenceFromVar (plugin->getSavedState().sequence).notes.empty(); });
        addStep ("undo brings it back", "document.querySelector('#undoBtn').click() || true", [this]
        {
            const bool ok = ! sequenceFromVar (plugin->getSavedState().sequence).notes.empty();
            if (ok)
            {
                plugin->getStateInformation (snapshot);
                transport.playing = false;
            }
            return ok;
        });
        addStep ("new song before loading a state", "document.querySelector('#newBtn').click() || true", [this]
        {
            const bool ok = sequenceFromVar (plugin->getSavedState().sequence).notes.empty();
            if (ok)
                plugin->setStateInformation (snapshot.getData(), (int) snapshot.getSize());
            return ok;
        });
        addStep ("a state loaded by the host appears", "window.__bullfinch.S.song.sections.length > 1", [this] { openEditor(); return true; });
        addStep ("a reopened window shows the same song", "!!window.__bullfinch && window.__bullfinch.S.song.sections.length > 1 && window.__bullfinch.S.playMode === 'song'");
        addStep ("patterns from the user's folder are listed", "document.querySelector('[data-mainview=patterns]').click() || document.querySelector('[data-kind=mine]').click()"
                 " || !!document.querySelector('[data-pattern=my-own]')");
        addStep ("back to what fits the genre", "document.querySelector('[data-kind=arp]').click() || true");
        addStep ("a pattern changes the notes", "document.querySelector('[data-mainview=patterns]').click() || document.querySelector('[data-pattern=arp-up]').click() || true", [this]
        {
            return plugin->getSavedState().song.contains ("arp-up");
        });
        addStep ("closing without saving the project", "true", [this] { editor.reset(); createPlugin(); openEditor(); return true; });
        addStep ("a new instance brings back the last song", "window.__bullfinch?.S.song.sections.some(s => s.pattern === 'arp-up') && document.querySelector('#status').textContent.includes('worked on last')");
        addStep ("the menu shows the version and waits for a click to look for updates", "document.querySelector('#updateBox b').textContent.startsWith('Bullfinch ') && !!document.querySelector('[data-update=check]')");
        addStep ("a click leaves the focus on a list, or Windows would close it", "(() => { const s = document.querySelector('#soundSel'); s.focus(); s.click(); return document.activeElement === s; })()");
        addStep ("the space bar does not open a list, and takes the focus from it", "(() => { const s = document.querySelector('#soundSel'); s.focus();"
                 " const free = s.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); return !free && document.activeElement !== s; })()");
        addStep ("a choice takes the focus from a list", "(() => { const s = document.querySelector('#soundSel'); s.focus(); s.dispatchEvent(new Event('change', { bubbles: true })); return document.activeElement !== s; })()");
        addStep ("preferences can be stored", "(() => { localStorage.setItem('t', '1'); return localStorage.getItem('t') === '1'; })()");
    }

    ~EditorTest() override
    {
        editor.reset();
        settings.deleteRecursively();
    }

    int failures = 0;

private:
    struct Step { juce::String name, script; std::function<bool()> check; };

    void addStep (const char* name, const char* script, std::function<bool()> check = {}) { steps.push_back ({ name, script, std::move (check) }); }

    void createPlugin()
    {
        plugin = std::make_unique<BullfinchProcessor>();
        plugin->setSettingsFolder (settings);
        plugin->setPlayHead (&transport);
        plugin->setRateAndBufferSizeDetails (48000, 512);
        plugin->prepareToPlay (48000, 512);
    }

    void openEditor()
    {
        waiting = false;
        editor.reset();
        editor.reset (plugin->createEditor());
        editor->addToDesktop (juce::ComponentPeer::windowHasTitleBar);
        editor->setTopLeftPosition (40, 60);
        editor->setVisible (true);
    }

    void timerCallback() override
    {
        juce::AudioBuffer<float> audio (2, 512);
        juce::MidiBuffer midi;
        plugin->processBlock (audio, midi);

        if (transport.playing)
            transport.ppq += 512 * 133.5 / (60 * 48000);

        if (step == steps.size())
        {
            stopTimer();
            juce::MessageManager::getInstance()->stopDispatchLoop();
            return;
        }

        if (++ticks % 10 != 0)
            return;

        // The very first start of a web view can take long on a fresh computer.
        if (ticks > (step == 0 ? 6000 : 800))
            finish (false);
        else if (scriptPassed)
        {
            if (steps[step].check == nullptr || steps[step].check())
                finish (true);
        }
        else if (waiting && ticks - askedAt < 300)
            return;    // steps click buttons, so a slow answer must not make a script run twice; a lost one may
        else if (auto* web = dynamic_cast<juce::WebBrowserComponent*> (editor->getChildComponent (0)))
        {
            waiting = true;
            askedAt = ticks;
            web->evaluateJavascript ("!!(" + steps[step].script + ")", [this, asked = step] (juce::WebBrowserComponent::EvaluationResult r)
            {
                if (asked != step)
                    return;

                waiting = false;
                if (r.getResult() != nullptr && (bool) *r.getResult())
                    scriptPassed = true;
            });
        }
    }

    void finish (bool ok)
    {
        std::cout << (ok ? "ok    " : "FAIL  ") << steps[step].name << std::endl;
        failures += ok ? 0 : 1;
        ++step;
        ticks = 0;
        scriptPassed = waiting = false;
    }

    const juce::File settings = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("BullfinchEditorTest");
    std::unique_ptr<BullfinchProcessor> plugin;
    FakeTransport transport;
    std::unique_ptr<juce::AudioProcessorEditor> editor;
    juce::MemoryBlock snapshot;
    std::vector<Step> steps;
    size_t step = 0;
    int ticks = 0, askedAt = 0;
    bool scriptPassed = false, waiting = false;
};
}

int main()
{
    const juce::ScopedJuceInitialiser_GUI juce;
    EditorTest test;
    juce::MessageManager::getInstance()->runDispatchLoop();
    return test.failures == 0 ? 0 : 1;
}
