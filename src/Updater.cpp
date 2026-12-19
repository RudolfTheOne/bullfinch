#include "Updater.h"
#include <juce_cryptography/juce_cryptography.h>

#if JUCE_MAC
 #include <Security/Security.h>
#endif

namespace
{
#if JUCE_MAC
struct Releaser { void operator() (CFTypeRef object) const { CFRelease (object); } };
template <typename Ref> using Owned = std::unique_ptr<std::remove_pointer_t<Ref>, Releaser>;
#endif

constexpr auto releaseFeed = "https://github.com/RudolfTheOne/bullfinch/releases/latest/download/update.json";
constexpr auto releaseKey = "04b2385fdf78fdeb0c6d86fa3e10b1bd2c0af48487227dfb3a16ecbd3597b81d53"
                            "4d8f2ea6781ffe0e390bb5be3c130fa4be098bbb973cd02c71ab0c506c9c1040";

constexpr juce::int64 largestManifest = 256 * 1024, largestDownload = 50 * 1024 * 1024;

Updater::Source publishedReleases()
{
    juce::MemoryBlock key;
    key.loadFromHexString (releaseKey);
    return { juce::URL (releaseFeed), key, JucePlugin_VersionString,
             juce::File::getSpecialLocation (juce::File::currentApplicationFile),
             juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory)
               #if JUCE_MAC
                .getChildFile ("Application Support")
               #endif
                .getChildFile ("Bullfinch").getChildFile ("update") };
}

juce::String versionOf (const juce::File& bundle)
{
    const auto info = juce::parseXML (bundle.getChildFile ("Contents/Info.plist"));
    const auto* dict = info != nullptr ? info->getChildByName ("dict") : nullptr;

    if (dict != nullptr)
        for (const auto* key : dict->getChildWithTagNameIterator ("key"))
            if (key->getAllSubText().trim() == "CFBundleShortVersionString")
                if (const auto* value = key->getNextElement())
                    return value->getAllSubText().trim();

    return {};
}
}

//==============================================================================
bool isSignedBy (const juce::MemoryBlock& publicKey, const juce::MemoryBlock& data, const juce::MemoryBlock& signature)
{
   #if JUCE_MAC
    const auto toData = [] (const juce::MemoryBlock& m) { return Owned<CFDataRef> (CFDataCreate (nullptr, static_cast<const UInt8*> (m.getData()), (CFIndex) m.getSize())); };

    const void* names[]  { kSecAttrKeyType, kSecAttrKeyClass };
    const void* values[] { kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeyClassPublic };
    const Owned<CFDictionaryRef> attributes (CFDictionaryCreate (nullptr, names, values, 2, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks));
    const Owned<SecKeyRef> key (SecKeyCreateWithData (toData (publicKey).get(), attributes.get(), nullptr));

    return key != nullptr
        && SecKeyVerifySignature (key.get(), kSecKeyAlgorithmECDSASignatureMessageX962SHA256, toData (data).get(), toData (signature).get(), nullptr);
   #else
    juce::ignoreUnused (publicKey, data, signature);
    return false;
   #endif
}

//==============================================================================
Updater::Updater() : Updater (publishedReleases()) {}

Updater::Updater (Source s) : Thread ("Bullfinch update"), source (std::move (s))
{
    // Installed earlier, but the host still runs the version it loaded at its start.
    const auto onDisk = versionOf (source.bundle);

    if (isNewer (onDisk, source.version))
    {
        status.stage = Stage::installed;
        status.latest = onDisk;
    }
}

Updater::~Updater()
{
    signalThreadShouldExit();

    {
        const juce::ScopedLock sl (lock);
        if (connection != nullptr)
            connection->cancel();
    }

    stopThread (-1);
}

Updater::Status Updater::getStatus() const
{
    const juce::ScopedLock sl (lock);
    return status;
}

bool Updater::canInstall() const
{
   #if JUCE_MAC
    return source.bundle.hasFileExtension ("vst3") && source.bundle.isDirectory()
        && source.bundle.getParentDirectory().hasWriteAccess();
   #else
    return false;
   #endif
}

bool Updater::isNewer (const juce::String& version, const juce::String& than)
{
    const auto a = juce::StringArray::fromTokens (version, ".", {}), b = juce::StringArray::fromTokens (than, ".", {});

    for (int i = 0; i < juce::jmax (a.size(), b.size()); ++i)
        if (a[i].getIntValue() != b[i].getIntValue())
            return a[i].getIntValue() > b[i].getIntValue();

    return false;
}

void Updater::check()
{
    if (getStatus().stage != Stage::installed)
        start (Job::check, Stage::checking);
}

void Updater::install()
{
    if (getStatus().stage == Stage::available && canInstall())
        start (Job::install, Stage::downloading);
}

void Updater::start (Job next, Stage stage)
{
    if (const auto now = getStatus().stage; now == Stage::checking || now == Stage::downloading)
        return;

    stopThread (-1);    // the last job has reported its result and is just ending
    job = next;
    setStatus ([stage] (Status& s) { s.stage = stage; s.problem = {}; s.progress = 0; });
    startThread();
}

void Updater::setStatus (std::function<void (Status&)> change)
{
    const juce::ScopedLock sl (lock);
    change (status);
    ++status.revision;
}

void Updater::fail (const char* problem)
{
    setStatus ([problem] (Status& s) { s.stage = Stage::failed; s.problem = problem; });
}

void Updater::run()
{
    if (job == Job::check) runCheck(); else runInstall();
}

//==============================================================================
void Updater::runCheck()
{
    int statusCode = 0;
    const auto manifest = fetch (source.feed, largestManifest, statusCode);

    if (! manifest)
        return fail (statusCode == 404 ? "unpublished" : "offline");

   #if JUCE_MAC
    const auto path = source.feed.toString (false);
    const auto signature = fetch (juce::URL (path + ".sig"), largestManifest, statusCode);

    if (! signature)
        return fail (statusCode == 404 ? "untrusted" : "offline");

    if (! isSignedBy (source.publicKey, *manifest, *signature))
        return fail ("untrusted");
   #endif

    const auto found = readRelease (*manifest);

    if (! found)
        return fail ("untrusted");

    release = *found;
    setStatus ([this] (Status& s)
    {
        s.latest = release.version;
        s.notes = release.notes;
        s.stage = isNewer (release.version, source.version) ? Stage::available : Stage::upToDate;
    });
}

std::optional<Updater::Release> Updater::readRelease (const juce::MemoryBlock& manifest) const
{
    const auto json = juce::JSON::parse (manifest.toString());
    const auto macos = json["macos"];
    Release r { json["version"].toString(), json["notes"].toString(), macos["sha256"].toString(), juce::URL (macos["url"].toString()) };

    if (r.version.isEmpty() || ! r.version.containsOnly ("0123456789.") || r.sha256.length() != 64)
        return std::nullopt;

    return r;
}

void Updater::runInstall()
{
    int statusCode = 0;
    const auto archive = fetch (release.download, largestDownload, statusCode, [this] (double progress)
    {
        setStatus ([progress] (Status& s) { s.progress = progress; });
    });

    if (threadShouldExit())
        return;

    if (! archive)
        return fail ("offline");

    if (! juce::SHA256 (*archive).toHexString().equalsIgnoreCase (release.sha256))
        return fail ("untrusted");

    source.workFolder.deleteRecursively();
    juce::MemoryInputStream stream (*archive, false);
    juce::ZipFile zip (stream);
    const auto fresh = source.workFolder.getChildFile ("new").getChildFile ("Bullfinch.vst3");
    const bool ok = source.workFolder.createDirectory().wasOk()
                 && zip.uncompressTo (fresh.getParentDirectory()).wasOk()
                 && fresh.getChildFile ("Contents/MacOS/Bullfinch").setExecutePermission (true)    // JUCE does not restore it
                 && versionOf (fresh) == release.version
                 && replaceBundle (fresh);

    if (source.bundle.exists())    // otherwise the old version is still in there
        source.workFolder.deleteRecursively();

    if (! ok)
        return fail ("disk");

    setStatus ([] (Status& s) { s.stage = Stage::installed; });
}

/** The host keeps the files it has open, so the running version goes on working until it is restarted. */
bool Updater::replaceBundle (const juce::File& newBundle) const
{
    const auto old = source.workFolder.getChildFile ("old.vst3");

    if (! source.bundle.moveFileTo (old))
        return false;

    if (newBundle.moveFileTo (source.bundle))
        return true;

    old.moveFileTo (source.bundle);
    return false;
}

std::optional<juce::MemoryBlock> Updater::fetch (const juce::URL& url, juce::int64 limit, int& statusCode, std::function<void (double)> onProgress)
{
    statusCode = 0;
    juce::WebInputStream web (url, false);
    web.withConnectionTimeout (10000).withNumRedirectsToFollow (5);

    {
        const juce::ScopedLock sl (lock);
        connection = &web;
    }

    const juce::ScopeGuard disconnect { [this] { const juce::ScopedLock sl (lock); connection = nullptr; } };

    if (threadShouldExit() || ! web.connect (nullptr))
        return std::nullopt;

    statusCode = web.getStatusCode();

    if (statusCode != 200)
        return std::nullopt;

    const auto total = web.getTotalLength();
    juce::MemoryBlock content;
    juce::HeapBlock<char> buffer (65536);

    while (! threadShouldExit())
    {
        const int read = web.read (buffer, 65536);

        if (read <= 0)
            return total < 0 || (juce::int64) content.getSize() == total ? std::optional (content) : std::nullopt;

        content.append (buffer, (size_t) read);

        if ((juce::int64) content.getSize() > limit)
            return std::nullopt;

        if (onProgress && total > 0)
            onProgress ((double) content.getSize() / (double) total);
    }

    return std::nullopt;
}
