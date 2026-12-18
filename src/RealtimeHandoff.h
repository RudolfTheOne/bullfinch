#pragma once

#include <juce_core/juce_core.h>
#include <memory>

/**
 * Passes immutable objects from the message thread to the audio thread. The audio thread never waits,
 * allocates or frees: it picks up the newest object when the lock happens to be free, and the one it
 * gives back is deleted by the next publish().
 */
template <typename T>
class RealtimeHandoff
{
public:
    void publish (std::unique_ptr<T> next)
    {
        const juce::SpinLock::ScopedLockType guard (lock);
        std::swap (pending, next);
        fresh = true;
    }

    const T& acquire()
    {
        const juce::SpinLock::ScopedTryLockType guard (lock);

        if (guard.isLocked() && fresh)
        {
            std::swap (active, pending);
            fresh = false;
        }

        return *active;
    }

private:
    juce::SpinLock lock;
    std::unique_ptr<T> active = std::make_unique<T>(), pending;
    bool fresh = false;
};
