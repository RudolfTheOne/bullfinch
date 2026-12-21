#pragma once

#include <juce_gui_extra/juce_gui_extra.h>
#include "PluginProcessor.h"
#include "Updater.h"

/** Shows the web interface and connects it to the processor; the calls are listed in web/audio/host.js. */
class BullfinchEditor : public juce::AudioProcessorEditor,
                        private juce::ChangeListener,
                        private juce::Timer
{
public:
    explicit BullfinchEditor (BullfinchProcessor&);
    ~BullfinchEditor() override;

    void paint (juce::Graphics&) override;
    void resized() override;

private:
    using Arguments = juce::Array<juce::var>;
    using Completion = juce::WebBrowserComponent::NativeFunctionCompletion;

    juce::WebBrowserComponent::Options makeOptions();
    std::optional<juce::WebBrowserComponent::Resource> getResource (const juce::String& path);

    juce::var describeState() const;
    juce::var readUserPatterns() const;
    juce::var describeUpdate() const;
    void dragMidi (int section);
    void saveFile (const juce::String& name, const juce::String& text, Completion);

    void timerCallback() override;
    void changeListenerCallback (juce::ChangeBroadcaster*) override;

    BullfinchProcessor& bullfinch;
    juce::MemoryInputStream archive;
    juce::ZipFile pages;
    std::unique_ptr<juce::FileChooser> chooser;
    BullfinchProcessor::Position lastSent;
    BullfinchProcessor::KeyboardState lastKeys;
    juce::SharedResourcePointer<Updater> updater;    // one for all open windows
    int lastUpdateRevision = 0;
    juce::WebBrowserComponent web;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (BullfinchEditor)
};
