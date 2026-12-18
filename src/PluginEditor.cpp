#include "PluginEditor.h"
#include <BinaryData.h>

namespace
{
const char* mimeTypeOf (const juce::String& path)
{
    if (path.endsWith (".html")) return "text/html";
    if (path.endsWith (".js"))   return "text/javascript";
    if (path.endsWith (".css"))  return "text/css";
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
    bullfinch.removeChangeListener (this);
    bullfinch.audition ({}, 0);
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
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider ([this] (const auto& path) { return getResource (path); })
        .withNativeFunction ("init", [this] (const Arguments&, Completion done)
        {
            lastSent = {};
            done (describeState());
        })
        .withNativeFunction ("saveState", [this] (const Arguments& a, Completion done)
        {
            bullfinch.setSong (argument (a, 0).toString(), argument (a, 1));
            done ({});
        })
        .withNativeFunction ("setPlayback", [this] (const Arguments& a, Completion done)
        {
            bullfinch.setPlayback (Playback::fromVar (argument (a, 0)));
            done ({});
        })
        .withNativeFunction ("audition", [this] (const Arguments& a, Completion done)
        {
            audition (a);
            done ({});
        })
        .withNativeFunction ("play", [this] (const Arguments& a, Completion done)
        {
            auto* o = new juce::DynamicObject();
            o->setProperty ("events", argument (a, 0));
            bullfinch.startPreview (sequenceFromVar (o), argument (a, 1), argument (a, 2), argument (a, 3));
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
    o->setProperty ("state", saved.song.isEmpty() ? juce::var() : juce::var (saved.song));
    o->setProperty ("playback", saved.playback.toVar());
    return o;
}

void BullfinchEditor::audition (const Arguments& a)
{
    std::vector<BullfinchProcessor::AuditionStep> steps;

    if (const auto* list = argument (a, 0).getArray())
    {
        for (const auto& item : *list)
        {
            BullfinchProcessor::AuditionStep step;
            step.startSeconds = item["start"];
            step.seconds = item["seconds"];

            if (const auto* notes = item["notes"].getArray())
                for (const auto& note : *notes)
                    step.chord.add (note);

            steps.push_back (step);
        }
    }

    bullfinch.audition (steps, argument (a, 1));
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
    chooser = std::make_unique<juce::FileChooser> ("Save", folder.getChildFile (name), "*.json");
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
}

void BullfinchEditor::changeListenerCallback (juce::ChangeBroadcaster*)
{
    web.emitEventIfBrowserIsVisible ("stateLoaded", describeState());
}
