// Step-by-step install help for browsers with no one-tap install: iPhone, iPad, Safari on Mac, UC, Firefox.
// Concept: meet each platform where it is. The steps match the buttons that browser actually shows.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { promptInstall, useInstall } from '../lib/install';
import { isAndroid, type InstallMethod } from '../lib/platform';
import { Icon } from './Icons';
import styles from './InstallSheet.module.css';

let openSheet: (() => void) | null = null;
export const showInstallSteps = () => openSheet?.();

// One tap where the browser has its own install dialog, the steps everywhere else.
export function startInstall(method: InstallMethod) {
  if (method === 'prompt') promptInstall();
  else showInstallSteps();
}

const APP_URL = `${location.origin}${import.meta.env.BASE_URL}app/`;
const OTHER_BROWSERS = 'Chrome, Edge or Brave';

function iosSteps(browser: string): ReactNode[] {
  const share =
    browser === 'Safari' ? (
      <>Tap <strong>Share</strong> <Icon name="share" className={`icon ${styles.inline}`} /> in the toolbar. On iOS 26, tap <strong>⋯</strong> first.</>
    ) : browser === 'Chrome' ? (
      <>Tap <strong>Share</strong> <Icon name="share" className={`icon ${styles.inline}`} /> in the address bar.</>
    ) : (
      <>Open the menu (<strong>⋯</strong> or <strong>☰</strong>) and tap <strong>Share</strong>.</>
    );
  return [
    share,
    <>Scroll down and tap <strong>Add to Home Screen</strong> <Icon name="plusSquare" className={`icon ${styles.inline}`} />.</>,
    <>Leave <strong>Open as Web App</strong> on if you see it, then tap <strong>Add</strong>.</>,
  ];
}

function content(method: InstallMethod, browser: string): { intro: string; steps: ReactNode[]; copy?: boolean } {
  switch (method) {
    case 'prompt': // the one-tap offer was used up: the browser's menu still has Install
      return content(isAndroid ? 'android-menu' : 'desktop-menu', browser);
    case 'ios':
      return { intro: 'Add Hisaab to your Home Screen. It opens full screen and works offline.', steps: iosSteps(browser) };
    case 'ios-safari-only':
      return { intro: `On this iOS version only Safari can add apps to the Home Screen.`, steps: ['Copy the link below and open it in Safari.', ...iosSteps('Safari')], copy: true };
    case 'mac-safari':
      return {
        intro: 'Add Hisaab to your Dock. It opens in its own window, like any other app.',
        steps: [<>In the menu bar, choose <strong>File › Add to Dock</strong>.</>, <>Click <strong>Add</strong>. Hisaab is now in your Dock and Launchpad.</>],
      };
    case 'android-menu':
      return {
        intro: `Add Hisaab to your home screen from ${browser}'s menu.`,
        steps: [
          <>Open the browser menu: <strong>⋮</strong> or <strong>☰</strong>, at the top or bottom of the screen.</>,
          <>Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.</>,
          <>Tap <strong>Add</strong> or <strong>Install</strong>. If your browser has neither, open this page in Chrome, where it's one tap.</>,
        ],
        copy: true,
      };
    case 'desktop-menu':
      return {
        intro: 'Install Hisaab to open it in its own window, from your Dock, Start menu or app launcher.',
        steps: [
          <>Click the <strong>Install</strong> icon at the right end of the address bar.</>,
          <>No icon? Open the browser menu and look for <strong>Install Hisaab</strong> or <strong>Install page as app</strong>.</>,
          'If Hisaab is already installed, open it from your apps instead.',
        ],
      };
    case 'in-app':
      return {
        intro: "You're in a browser inside another app, which can't install apps.",
        steps: [<>Tap <strong>⋯</strong> or the share icon and choose <strong>Open in browser</strong>, or copy the link below.</>, 'Then install Hisaab from your browser.'],
        copy: true,
      };
    default:
      return {
        intro: `${browser} on a computer can't install web apps. Hisaab works just as well in this tab; bookmark it to come back.`,
        steps: [`To install it, open the link below in ${OTHER_BROWSERS}.`],
        copy: true,
      };
  }
}

export function InstallSheet() {
  const dialog = useRef<HTMLDialogElement>(null);
  const { method, browser } = useInstall();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    openSheet = () => {
      setCopied(false);
      dialog.current?.showModal(); // the native dialog traps focus and closes on Escape
    };
    return () => {
      openSheet = null;
    };
  }, []);

  const { intro, steps, copy } = content(method, browser);
  const copyLink = () => navigator.clipboard?.writeText(APP_URL).then(() => setCopied(true), () => setCopied(false));

  return (
    <dialog ref={dialog} className={styles.sheet} aria-labelledby="install-title" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <h2 id="install-title"><Icon name="phone" /> Install Hisaab</h2>
      <p className="muted">{intro}</p>
      <ol className={styles.steps}>{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
      {copy && (
        <div className={styles.link}>
          <code>{APP_URL}</code>
          <button className="btn" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      )}
      <button className="btn btn-primary" onClick={() => dialog.current?.close()}>Done</button>
    </dialog>
  );
}
