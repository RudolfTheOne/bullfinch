#pragma once

#include <juce_core/juce_core.h>

/**
    Looks for a newer release and installs it, each only when asked to; nothing here runs on its own.

    A release carries update.json, with the version, the notes and the SHA-256 of the download, and
    update.json.sig, its ECDSA P-256 signature. Nothing unsigned is ever installed.
    scripts/sign-release.sh writes both files.
*/
class Updater : private juce::Thread
{
public:
    struct Source
    {
        juce::URL feed;                 // update.json; the signature is next to it
        juce::MemoryBlock publicKey;    // uncompressed point, 65 bytes
        juce::String version;           // of the running plugin
        juce::File bundle;              // where the running plugin is installed
        juce::File workFolder;          // for the download; from another disk nothing is installed, as moving would not be safe
    };

    enum class Stage { idle, checking, upToDate, available, downloading, installed, failed };

    struct Status
    {
        Stage stage = Stage::idle;
        juce::String latest, notes;
        juce::String problem;           // 'offline', 'unpublished', 'untrusted' or 'disk'
        double progress = 0;
        int revision = 0;               // grows with every change
    };

    Updater();
    explicit Updater (Source);
    ~Updater() override;

    void check();
    void install();

    Status getStatus() const;
    juce::String getVersion() const { return source.version; }

    /** False on Windows, for the standalone app and in folders only an administrator can change. */
    bool canInstall() const;

    static bool isNewer (const juce::String& version, const juce::String& than);

private:
    struct Release { juce::String version, notes, sha256; juce::URL download; };
    enum class Job { check, install };

    void run() override;
    void runCheck();
    void runInstall();
    void start (Job, Stage);
    void setStatus (std::function<void (Status&)>);
    void fail (const char* problem);

    /** The whole content, or nothing; statusCode tells a missing file from a missing connection. */
    std::optional<juce::MemoryBlock> fetch (const juce::URL&, juce::int64 limit, int& statusCode, std::function<void (double)> onProgress = {});
    std::optional<Release> readRelease (const juce::MemoryBlock& manifest) const;
    bool replaceBundle (const juce::File& newBundle) const;

    const Source source;
    Job job = Job::check;
    Release release;

    mutable juce::CriticalSection lock;
    Status status;
    juce::WebInputStream* connection = nullptr;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (Updater)
};

/** True when the signature (ECDSA P-256 with SHA-256, DER) fits the data. Always false where updates are not installed. */
bool isSignedBy (const juce::MemoryBlock& publicKey, const juce::MemoryBlock& data, const juce::MemoryBlock& signature);
