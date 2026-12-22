#include "PluginEditor.h"
#include <BinaryData.h>

namespace
{
const char* mimeTypeOf (const juce::String& path)
{
    if (path.endsWith (".html")) return "text/html";
    if (path.endsWith (".js"))   return "text/javascript";
    if (path.endsWith (".css"))  return "text/css";
    if (path.endsWith (".png"))  return "image/png";
    return "application/octet-stream";
}

juce::var argument (const juce::Array<juce::var>& arguments, int index)
{
    return index < arguments.size() ? arguments[index] : juce::var();
}
}

BullfinchEditor::BullfinchEditor (BullfinchProcessor& p)
    : AudioProcessorEditor (&p),
      bullfinch (p),
      archive (BinaryData::web_zip, BinaryData::web_zipSize, false),
      pages (archive),
      web (makeOptions())
{
    const auto saved = bullfinch.getSavedState();
    addAndMakeVisible (web);
    setResizable (true, true);
    setResizeLimits (1000, 640, 3200, 2000);
    setSize (saved.editorWidth, saved.editorHeight);

    web.goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
    bullfinch.addChangeListener (this);
    startTimerHz (30);
}

BullfinchEditor::~BullfinchEditor()
{
    chooser.reset();
    bullfinch.removeChangeListener (this);
    bullfinch.audition ({}, 120);
    bullfinch.stopPreview();
}

void BullfinchEditor::paint (juce::Graphics& g)
{
    g.fillAll (juce::Colour (0xff12100f));
}

void BullfinchEditor::resized()
{
    web.setBounds (getLocalBounds());
    bullfinch.setEditorSize (getWidth(), getHeight());
}

//==============================================================================
juce::WebBrowserComponent::Options BullfinchEditor::makeOptions()
{
    return juce::WebBrowserComponent::Options {}
       #if JUCE_WINDOWS
        .withBackend (juce::WebBrowserComponent::Options::Backend::webview2)
        .withWinWebView2Options (juce::WebBrowserComponent::Options::WinWebView2 {}
            .withUserDataFolder (juce::File::getSpecialLocation (juce::File::windowsLocalAppData).getChildFile ("Bullfinch").getChildFile ("WebView2"))    // keeps the preferences, so not a temporary folder
            .withBackgroundColour (juce::Colour (0xff12100f)))
       #endif
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider ([this] (const auto& path) { return getResource (path); })
        .withNativeFunction ("init", [this] (const Arguments&, Completion done)
        {
            lastSent = {};
            const auto state = describeState();
            state.getDynamicObject()->setProperty ("userPatterns", readUserPatterns());
            state.getDynamicObject()->setProperty ("update", describeUpdate());
            done (state);
        })
        .withNativeFunction ("saveState", [this] (const Arguments& a, Completion done)
        {
            bullfinch.setSong (argument (a, 0).toString(), argument (a, 1), argument (a, 2));
            done ({});
        })
        .withNativeFunction ("setPlayback", [this] (const Arguments& a, Completion done)
        {
            bullfinch.choosePlayback (Playback::fromVar (argument (a, 0)));
            done ({});
        })
        .withNativeFunction ("setKeyboard", [this] (const Arguments& a, Completion done)
        {
            bullfinch.setKeyboard (argument (a, 0));
            done ({});
        })
        .withNativeFunction ("playKey", [this] (const Arguments& a, Completion done)
        {
            bullfinch.playKey (argument (a, 0), argument (a, 1));
            done ({});
        })
        .withNativeFunction ("audition", [this] (const Arguments& a, Completion done)
        {
            bullfinch.audition (sequenceFromVar (argument (a, 0)), argument (a, 1));
            done ({});
        })
        .withNativeFunction ("play", [this] (const Arguments& a, Completion done)
        {
            bullfinch.startPreview (sequenceFromVar (argument (a, 0)), argument (a, 1), argument (a, 2), argument (a, 3));
            done ({});
        })
        .withNativeFunction ("stop", [this] (const Arguments&, Completion done)
        {
            bullfinch.stopPreview();
            done ({});
        })
        .withNativeFunction ("setTempo", [this] (const Arguments& a, Completion done)
        {
            bullfinch.setPreviewTempo (argument (a, 0));
            done ({});
        })
        .withNativeFunction ("openPatternsFolder", [this] (const Arguments&, Completion done)
        {
            const auto folder = bullfinch.getPatternsFolder();
            folder.createDirectory();
            folder.startAsProcess();
            done ({});
        })
        .withNativeFunction ("checkForUpdates", [this] (const Arguments&, Completion done)
        {
            updater->check();
            done ({});
        })
        .withNativeFunction ("installUpdate", [this] (const Arguments&, Completion done)
        {
            updater->install();
            done ({});
        })
        .withNativeFunction ("openReleases", [] (const Arguments&, Completion done)
        {
            juce::URL ("https://github.com/RudolfTheOne/bullfinch/releases").launchInDefaultBrowser();
            done ({});
        })
        .withNativeFunction ("openSupport", [] (const Arguments&, Completion done)
        {
            // The website says how to buy the author a coffee, so the way can change without a new plugin.
            juce::URL ("https://rudolftheone.github.io/bullfinch/#donate").launchInDefaultBrowser();
            done ({});
        })
        .withNativeFunction ("dragMidi", [this] (const Arguments& a, Completion done)
        {
            dragMidi (argument (a, 0));
            done ({});
        })
        .withNativeFunction ("saveFile", [this] (const Arguments& a, Completion done)
        {
            saveFile (argument (a, 0).toString(), argument (a, 1).toString(), std::move (done));
        });
}

std::optional<juce::WebBrowserComponent::Resource> BullfinchEditor::getResource (const juce::String& url)
{
    const auto path = url == "/" ? juce::String ("index.html") : url.substring (1).upToFirstOccurrenceOf ("?", false, false);
    const std::unique_ptr<juce::InputStream> stream (pages.createStreamForEntry (pages.getIndexOfFileName (path)));

    if (stream == nullptr)
        return std::nullopt;

    juce::MemoryBlock block;
    stream->readIntoMemoryBlock (block);
    const auto* data = static_cast<const std::byte*> (block.getData());
    return juce::WebBrowserComponent::Resource { { data, data + block.getSize() }, mimeTypeOf (path) };
}

//==============================================================================
juce::var BullfinchEditor::describeState() const
{
    const auto saved = bullfinch.getSavedState();
    auto* o = new juce::DynamicObject();
    const auto last = saved.song.isEmpty() ? bullfinch.readLastSong() : juce::String();
    o->setProperty ("state", saved.song.isNotEmpty() ? saved.song : last);
    o->setProperty ("isNew", saved.song.isEmpty());
    o->setProperty ("isLastSong", last.isNotEmpty());
    o->setProperty ("playback", saved.playback.toVar());

    if (saved.keyboard.isObject())
    {
        auto* k = new juce::DynamicObject();
        for (const auto* setting : { "mode", "split", "inKeyOnly" })
            k->setProperty (setting, saved.keyboard[setting]);
        o->setProperty ("keyboard", k);
    }

    return o;
}

juce::var BullfinchEditor::readUserPatterns() const
{
    constexpr juce::int64 largestFile = 20 * 1024 * 1024;
    juce::Array<juce::var> files;

    auto found = bullfinch.getPatternsFolder().findChildFiles (juce::File::findFiles, false, "*.json");
    found.sort();

    for (const auto& file : found)
    {
        if (file.getSize() > largestFile)
            continue;

        auto* o = new juce::DynamicObject();
        o->setProperty ("name", file.getFileName());
        o->setProperty ("text", file.loadFileAsString());
        files.add (o);
    }

    return files;
}

juce::var BullfinchEditor::describeUpdate() const
{
    static const char* const stages[] { "idle", "checking", "upToDate", "available", "downloading", "installed", "failed" };
    const auto status = updater->getStatus();
    auto* o = new juce::DynamicObject();
    o->setProperty ("stage", stages[(size_t) status.stage]);
    o->setProperty ("version", updater->getVersion());
    o->setProperty ("latest", status.latest);
    o->setProperty ("notes", status.notes);
    o->setProperty ("problem", status.problem);
    o->setProperty ("progress", status.progress);
    o->setProperty ("canInstall", updater->canInstall());
    return o;
}

void BullfinchEditor::dragMidi (int section)
{
    const auto folder = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("Bullfinch");
    const auto file = writeMidiFile (bullfinch.getSavedState().sequence, section, folder);

    if (file != juce::File())
        juce::DragAndDropContainer::performExternalDragDropOfFiles ({ file.getFullPathName() }, false, &web);
}

void BullfinchEditor::saveFile (const juce::String& name, const juce::String& text, Completion done)
{
    const auto folder = juce::File::getSpecialLocation (juce::File::userDocumentsDirectory);
    chooser = std::make_unique<juce::FileChooser> ("Save", folder.getChildFile (juce::File::createLegalFileName (name)), "*.json");
    chooser->launchAsync (juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::warnAboutOverwriting,
                          [text, finish = std::move (done)] (const juce::FileChooser& c)
                          {
                              const auto file = c.getResult();
                              finish (file != juce::File() && file.replaceWithText (text));
                          });
}

//==============================================================================
void BullfinchEditor::timerCallback()
{
    const auto now = bullfinch.getPosition();

    if (now.hostPlaying != lastSent.hostPlaying || ! juce::exactlyEqual (now.hostBpm, lastSent.hostBpm)
        || ! juce::exactlyEqual (now.songBeat, lastSent.songBeat))
    {
        auto* o = new juce::DynamicObject();
        o->setProperty ("playing", now.hostPlaying);
        o->setProperty ("bpm", now.hostBpm > 0 ? juce::var (now.hostBpm) : juce::var());
        o->setProperty ("beat", now.songBeat >= 0 ? juce::var (now.songBeat) : juce::var());
        web.emitEventIfBrowserIsVisible ("transport", o);
    }

    if (now.previewPlaying || now.previewPlaying != lastSent.previewPlaying || now.previewId != lastSent.previewId)
    {
        auto* o = new juce::DynamicObject();
        o->setProperty ("playing", now.previewPlaying);
        o->setProperty ("beat", now.previewBeat);
        o->setProperty ("id", now.previewId);
        web.emitEventIfBrowserIsVisible ("preview", o);
    }

    lastSent = now;

    if (const auto keys = bullfinch.getKeyboardState(); ! (keys == lastKeys))
    {
        lastKeys = keys;
        juce::Array<juce::var> held;
        for (int note = 0; note < 128; ++note)
            if ((keys.held[(size_t) note / 32] >> (note % 32)) & 1u)
                held.add (note);

        auto* o = new juce::DynamicObject();
        o->setProperty ("held", held);
        o->setProperty ("root", keys.root);
        o->setProperty ("modifier", keys.modifier);
        o->setProperty ("source", juce::StringArray { "none", "left", "target", "loop" }[keys.source]);
        o->setProperty ("strikes", keys.strikes);
        web.emitEventIfBrowserIsVisible ("keyboard", o);
    }

    if (const auto revision = updater->getStatus().revision; revision != lastUpdateRevision)
    {
        lastUpdateRevision = revision;
        web.emitEventIfBrowserIsVisible ("update", describeUpdate());
    }
}

void BullfinchEditor::changeListenerCallback (juce::ChangeBroadcaster*)
{
    web.emitEventIfBrowserIsVisible ("stateLoaded", describeState());
}
