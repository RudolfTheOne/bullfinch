// Runs the updater against a small web server on this computer, with a key made for the test.

#include "Updater.h"
#include <juce_cryptography/juce_cryptography.h>
#include <juce_events/juce_events.h>
#include <iostream>

#if JUCE_MAC
 #include <Security/Security.h>
#endif

namespace
{
int failures = 0;

void check (bool ok, const juce::String& what)
{
    std::cout << (ok ? "ok    " : "FAIL  ") << what << std::endl;
    failures += ok ? 0 : 1;
}

juce::MemoryBlock bytes (const juce::String& text) { return { text.toRawUTF8(), text.getNumBytesAsUTF8() }; }

struct Server : private juce::Thread
{
    Server() : Thread ("Test server")
    {
        while (! socket.createListener (port, "127.0.0.1"))
            ++port;

        startThread();
    }

    ~Server() override
    {
        signalThreadShouldExit();
        socket.close();
        stopThread (-1);
    }

    juce::URL url (const juce::String& name) const { return juce::URL ("http://127.0.0.1:" + juce::String (port) + "/" + name); }

    void serve (const juce::String& name, juce::MemoryBlock content) { const juce::ScopedLock sl (lock); files["/" + name] = std::move (content); }

    int requests() const { return count; }

private:
    void run() override
    {
        while (! threadShouldExit())
        {
            const std::unique_ptr<juce::StreamingSocket> client (socket.waitForNextConnection());

            if (client == nullptr)
                continue;

            juce::String request;
            char c = 0;
            while (! request.endsWith ("\r\n\r\n") && client->read (&c, 1, true) == 1)
                request << juce::String::charToString ((juce::juce_wchar) c);

            ++count;
            const juce::ScopedLock sl (lock);
            const auto file = files.find (request.fromFirstOccurrenceOf (" ", false, false).upToFirstOccurrenceOf (" ", false, false));
            const bool found = file != files.end();
            const auto size = found ? file->second.getSize() : 0;
            const auto head = juce::String (found ? "HTTP/1.1 200 OK" : "HTTP/1.1 404 Not Found") + "\r\nConnection: close\r\nContent-Length: " + juce::String (size) + "\r\n\r\n";
            client->write (head.toRawUTF8(), (int) head.getNumBytesAsUTF8());

            for (size_t sent = 0; found && sent < size;)
            {
                const int n = client->write (juce::addBytesToPointer (file->second.getData(), sent), (int) juce::jmin (size - sent, (size_t) 65536));
                if (n <= 0)
                    break;
                sent += (size_t) n;
            }
        }
    }

    int port = 48731;
    std::atomic<int> count { 0 };
    juce::StreamingSocket socket;
    juce::CriticalSection lock;
    std::map<juce::String, juce::MemoryBlock> files;
};

struct Key
{
   #if JUCE_MAC
    Key()
    {
        const int bits = 256;
        const auto size = CFNumberCreate (nullptr, kCFNumberIntType, &bits);
        const void* names[]  { kSecAttrKeyType, kSecAttrKeySizeInBits };
        const void* values[] { kSecAttrKeyTypeECSECPrimeRandom, size };
        const auto attributes = CFDictionaryCreate (nullptr, names, values, 2, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
        key = SecKeyCreateRandomKey (attributes, nullptr);
        const auto publicKey = SecKeyCopyPublicKey (key);
        point = take (SecKeyCopyExternalRepresentation (publicKey, nullptr));
        CFRelease (publicKey);
        CFRelease (attributes);
        CFRelease (size);
    }

    ~Key() { CFRelease (key); }

    juce::MemoryBlock sign (const juce::MemoryBlock& data) const
    {
        const auto content = CFDataCreate (nullptr, static_cast<const UInt8*> (data.getData()), (CFIndex) data.getSize());
        const auto signature = take (SecKeyCreateSignature (key, kSecKeyAlgorithmECDSASignatureMessageX962SHA256, content, nullptr));
        CFRelease (content);
        return signature;
    }

    static juce::MemoryBlock take (CFDataRef data)
    {
        juce::MemoryBlock block (CFDataGetBytePtr (data), (size_t) CFDataGetLength (data));
        CFRelease (data);
        return block;
    }

    SecKeyRef key = nullptr;
   #else
    juce::MemoryBlock sign (const juce::MemoryBlock&) const { return {}; }
   #endif
    juce::MemoryBlock point;
};

void makeBundle (const juce::File& bundle, const juce::String& version)
{
    bundle.getChildFile ("Contents/MacOS").createDirectory();
    bundle.getChildFile ("Contents/MacOS/Bullfinch").replaceWithText ("code of " + version);
    bundle.getChildFile ("Contents/Info.plist").replaceWithText (R"(<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleName</key><string>Bullfinch</string><key>CFBundleShortVersionString</key><string>)"
                                                                 + version + "</string></dict></plist>");
}

juce::MemoryBlock zipOf (const juce::File& bundle)
{
    juce::ZipFile::Builder builder;
    for (const auto& file : bundle.findChildFiles (juce::File::findFiles, true))
        builder.addFile (file, 9, file.getRelativePathFrom (bundle.getParentDirectory()).replaceCharacter ('\\', '/'));

    juce::MemoryOutputStream out;
    builder.writeToStream (out, nullptr);
    return out.getMemoryBlock();
}

Updater::Status waitFor (Updater& updater)
{
    for (int i = 0; i < 3000; ++i)
    {
        const auto status = updater.getStatus();
        if (status.stage != Updater::Stage::checking && status.stage != Updater::Stage::downloading)
            return status;
        juce::Thread::sleep (5);
    }

    return {};
}

/** A command is ignored while the one before is still ending, so ask until it is taken. */
Updater::Status checkNow (Updater& updater)
{
    const auto before = updater.getStatus().revision;
    for (int i = 0; i < 1000 && updater.getStatus().revision == before; ++i) { updater.check(); juce::Thread::sleep (2); }
    return waitFor (updater);
}

Updater::Status installNow (Updater& updater)
{
    const auto before = updater.getStatus().revision;
    for (int i = 0; i < 1000 && updater.getStatus().revision == before; ++i) { updater.install(); juce::Thread::sleep (2); }
    return waitFor (updater);
}
}

int main()
{
    const juce::ScopedJuceInitialiser_GUI juce;
    using Stage = Updater::Stage;

    check (Updater::isNewer ("0.2.0", "0.1.9") && Updater::isNewer ("0.10.0", "0.9.0") && Updater::isNewer ("1.0", "0.9.9"), "newer versions");
    check (! Updater::isNewer ("0.1.0", "0.1.0") && ! Updater::isNewer ("0.1", "0.1.0") && ! Updater::isNewer ("0.0.9", "0.1.0") && ! Updater::isNewer ({}, "0.1.0"), "same and older versions");

    const auto folder = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("BullfinchUpdaterTest");
    folder.deleteRecursively();
    const auto installed = folder.getChildFile ("plugins/Bullfinch.vst3"), next = folder.getChildFile ("next/Bullfinch.vst3");
    const auto code = [&] { return installed.getChildFile ("Contents/MacOS/Bullfinch").loadFileAsString(); };
    makeBundle (installed, "0.1.0");
    makeBundle (next, "0.2.0");

    Server server;
    const Key key, otherKey;
    const auto archive = zipOf (next);
    const Updater::Source source { server.url ("update.json"), key.point, "0.1.0", installed, folder.getChildFile ("work") };

    const auto publish = [&] (const juce::String& version, const juce::String& hash, const Key& signer)
    {
        const auto manifest = bytes (R"({"version":")" + version + R"(","notes":"Better chords","macos":{"url":")" + server.url ("new.zip").toString (false) + R"(","sha256":")" + hash + "\"}}");
        server.serve ("update.json", manifest);
        server.serve ("update.json.sig", signer.sign (manifest));
    };
    const auto hash = juce::SHA256 (archive).toHexString();

    {
        Updater updater (source);
        juce::Thread::sleep (100);
        check (updater.getStatus().stage == Stage::idle && server.requests() == 0, "no connection before a click");
        auto status = checkNow (updater);
        check (status.stage == Stage::failed && status.problem == "unpublished", "nothing published: " + status.problem);

        publish ("0.1.0", hash, key);
        check (checkNow (updater).stage == Stage::upToDate, "the same version is up to date");
        publish ("0.2.0", hash, key);
        status = checkNow (updater);
        check (status.stage == Stage::available && status.latest == "0.2.0" && status.notes == "Better chords", "a newer version is offered with its notes");
        server.serve ("update.json", bytes ("<html>"));
        check (checkNow (updater).problem == "untrusted", "nonsense instead of a release");
    }

    {
        auto away = source;
        away.feed = juce::URL ("http://127.0.0.1:1/update.json");
        Updater updater (away);
        check (checkNow (updater).problem == "offline", "no connection");
    }

   #if JUCE_MAC
    {
        Updater updater (source);
        publish ("0.2.0", hash, otherKey);
        check (checkNow (updater).problem == "untrusted", "a release signed with another key is refused");
        updater.install();
        check (updater.getStatus().stage == Stage::failed, "and cannot be installed");

        publish ("0.2.0", hash, key);
        auto damaged = archive;
        damaged[100] = (char) ~damaged[100];
        server.serve ("new.zip", damaged);
        checkNow (updater);
        check (installNow (updater).problem == "untrusted" && code() == "code of 0.1.0", "a download that does not match is not installed");

        server.serve ("new.zip", archive);
        checkNow (updater);
        check (installNow (updater).stage == Stage::installed && code() == "code of 0.2.0", "a signed release replaces the plugin");
        check (! source.workFolder.exists() && installed.getParentDirectory().getNumberOfChildFiles (juce::File::findFilesAndDirectories) == 1, "nothing is left behind");
    }

    {
        Updater updater (source);
        const auto status = updater.getStatus();
        check (status.stage == Stage::installed && status.latest == "0.2.0", "until the host restarts, it says so");
    }

    {
        makeBundle (installed, "0.1.0");
        Updater updater (source);
        publish ("0.3.0", hash, key);
        checkNow (updater);
        check (installNow (updater).problem == "disk" && code() == "code of 0.1.0", "an archive with another version inside is refused");
        installed.getParentDirectory().setReadOnly (true);
        check (! updater.canInstall(), "no install into a folder that cannot be changed");
        installed.getParentDirectory().setReadOnly (false);
    }
   #endif

    folder.deleteRecursively();
    std::cout << (failures == 0 ? "All passed" : juce::String (failures) + " failed") << std::endl;
    return failures == 0 ? 0 : 1;
}
