import { useEffect, useState } from 'react';
import { preferences } from '../storage/preferences';

/** Chromium's install event, not yet in the DOM typings. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const STANDALONE_QUERY = '(display-mode: standalone)';
const IOS_DEVICE = /iPad|iPhone|iPod/;
const MAC_PLATFORM = 'MacIntel';
const HINT_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

export function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia(STANDALONE_QUERY).matches;
}

export function isIos(): boolean {
  // iPadOS reports a Mac platform but has touch.
  return IOS_DEVICE.test(navigator.userAgent) || (navigator.platform === MAC_PLATFORM && navigator.maxTouchPoints > 1);
}

function isSnoozed(): boolean {
  const dismissedAt = preferences.installHintDismissedAt();
  return dismissedAt !== null && Date.now() - dismissedAt < HINT_SNOOZE_MS;
}

export type InstallMode = 'prompt' | 'ios-instructions' | null;

/**
 * Installing matters for data safety: browsers (Safari especially) may clear storage
 * for sites that are not installed and not visited for a while.
 */
export function useInstallPrompt(): { mode: InstallMode; install(): Promise<void>; dismiss(): void } {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(() => isStandalone() || isSnoozed());

  useEffect(() => {
    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setDeferred(null);
      setHidden(true);
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const mode: InstallMode = hidden ? null : deferred ? 'prompt' : isIos() ? 'ios-instructions' : null;

  return {
    mode,
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
    },
    dismiss: () => {
      preferences.dismissInstallHint();
      setHidden(true);
    },
  };
}
