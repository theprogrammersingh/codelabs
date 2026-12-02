// Works out how this browser installs web apps, so the install prompt can show the right steps.
// Concept: progressive enhancement. One tap where the browser offers it, clear steps everywhere else.

export type InstallMethod =
  | 'installed' // already running as an installed app
  | 'prompt' // the browser lets us open its install dialog (Chrome, Edge, Brave, Samsung Internet…)
  | 'ios' // iPhone or iPad: Share, then Add to Home Screen
  | 'ios-safari-only' // iOS before 16.4 outside Safari: only Safari can add to the Home Screen
  | 'mac-safari' // Safari 17+ on a Mac: File, then Add to Dock
  | 'android-menu' // an Android browser without one-tap install (UC, Opera, Firefox…): its menu has it
  | 'desktop-menu' // a Chromium browser on a computer that hasn't offered its dialog yet
  | 'in-app' // a browser inside another app (Instagram, Facebook…): open a real browser first
  | 'unsupported'; // Firefox, Opera or older Safari on a computer

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;

// iPadOS says it's a Mac, so a touch screen gives it away.
export const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/i.test(ua);

export function isStandalone(): boolean {
  const modes = ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'];
  return (
    modes.some((mode) => matchMedia(`(display-mode: ${mode})`).matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

// Apps that open links in their own browser (they can't install web apps).
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|TikTok|musical_ly|BytedanceWebview|MicroMessenger|Twitter|Pinterest|; wv\)/i;

export function browserName(): string {
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/UCBrowser|UCWEB/.test(ua)) return 'UC Browser';
  if (/OPR\/|Opera|OPiOS|OPT\//.test(ua)) return 'Opera';
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge';
  if ('brave' in navigator) return 'Brave';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/CriOS|Chrome|Chromium/.test(ua)) return 'Chrome';
  if (/Safari/.test(ua)) return 'Safari';
  return 'your browser';
}

function version(pattern: RegExp): number {
  const match = ua.match(pattern);
  return match ? parseFloat(`${match[1]}.${match[2] ?? 0}`) : 0;
}

export function installMethod(hasPrompt: boolean): InstallMethod {
  if (isStandalone()) return 'installed';
  // On iOS every real browser says "Safari/" in its user agent; app web views usually don't.
  if (IN_APP.test(ua) || (isIOS && !/Safari\//.test(ua))) return 'in-app';
  if (hasPrompt) return 'prompt';
  const browser = browserName();
  if (isIOS) return browser === 'Safari' || version(/OS (\d+)_(\d+)/) >= 16.4 ? 'ios' : 'ios-safari-only';
  if (isAndroid) return 'android-menu';
  if (browser === 'Safari') return version(/Version\/(\d+)\.?(\d+)?/) >= 17 ? 'mac-safari' : 'unsupported';
  if (browser === 'Firefox' || browser === 'Opera') return 'unsupported';
  return 'desktop-menu';
}
