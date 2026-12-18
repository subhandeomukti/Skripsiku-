import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __skripsikuDeferredPrompt?: BeforeInstallPromptEvent | null;
    __skripsikuAppInstalled?: boolean;
  }
}

function getGlobalPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null;
  return window.__skripsikuDeferredPrompt ?? null;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getGlobalPrompt()
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      Boolean(window.__skripsikuAppInstalled) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [autoInstallRequested, setAutoInstallRequested] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [appUrl, setAppUrl] = useState('');
  const [chromeIntentUrl, setChromeIntentUrl] = useState('');

  useEffect(() => {
    const checkStandalone = () =>
      Boolean(window.__skripsikuAppInstalled) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());

    const existingPrompt = getGlobalPrompt();
    if (existingPrompt) {
      setDeferredPrompt(existingPrompt);
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    const android = /android/.test(ua);
    const inApp =
      /wv\)|fbav|fban|instagram|line\/|whatsapp|micromessenger|bytedance|musical_ly|tiktok/.test(
        ua
      );

    setIsIOS(ios);
    setIsAndroid(android);
    setIsInAppBrowser(inApp);
    setAppUrl(window.location.origin);

    const hostAndPath = `${window.location.host}${window.location.pathname}${window.location.search}`;
    setChromeIntentUrl(
      `intent://${hostAndPath}#Intent;scheme=https;package=com.android.chrome;end`
    );

    const params = new URLSearchParams(window.location.search);
    if (params.get('autoinstall') === '1') {
      setAutoInstallRequested(true);
    }

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    const syncFromGlobal = () => {
      setDeferredPrompt(getGlobalPrompt());
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      window.__skripsikuDeferredPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      window.__skripsikuDeferredPrompt = null;
      window.__skripsikuAppInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
      setAutoInstallRequested(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('skripsiku-pwa-prompt-ready', syncFromGlobal);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('skripsiku-pwa-installed', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('skripsiku-pwa-prompt-ready', syncFromGlobal);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('skripsiku-pwa-installed', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    let promptEvent = deferredPrompt || getGlobalPrompt();

    // If Service Worker just registered on first visit, wait briefly for Chrome to emit beforeinstallprompt
    if (!promptEvent && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(resolve, 900)),
        ]);
        await new Promise((resolve) => setTimeout(resolve, 250));
        promptEvent = getGlobalPrompt();
      } catch {
        // Ignore SW wait timeout
      }
    }

    if (!promptEvent) return false;

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        window.__skripsikuDeferredPrompt = null;
        window.__skripsikuAppInstalled = true;
        setIsInstalled(true);
        setDeferredPrompt(null);
        setAutoInstallRequested(false);
        return true;
      }
      // After dismissal, Chrome invalidates that single BeforeInstallPromptEvent instance
      window.__skripsikuDeferredPrompt = null;
      setDeferredPrompt(null);
      return false;
    } catch {
      return false;
    }
  };

  const dismissAutoInstall = () => {
    setAutoInstallRequested(false);
    setBannerDismissed(true);
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    autoInstallRequested,
    bannerDismissed,
    appUrl,
    chromeIntentUrl,
    install,
    dismissAutoInstall,
  };
}
