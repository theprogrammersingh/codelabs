// The app frame: header with the brain badge, the four screens, and the tab bar (a side rail on wide screens).
// Concept: the agent is one part of a normal app. Chat and the Expenses list share the same data.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Chat } from './components/Chat';
import { InstallBanner, UpdateBanner } from './components/AppBanners';
import { ConfirmSheet } from './components/ConfirmSheet';
import { Expenses } from './components/Expenses';
import { Icon, Robot, type IconName } from './components/Icons';
import { InstallSheet } from './components/InstallSheet';
import { KeySetup } from './components/KeySetup';
import { Settings } from './components/Settings';
import { Studio } from './components/Studio';
import { Toast } from './components/Toast';
import { setPrefs, usePrefs } from './lib/prefs';
import { useFixedShell } from './lib/viewport';
import styles from './App.module.css';

type Tab = 'chat' | 'expenses' | 'studio' | 'settings';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'expenses', label: 'Expenses', icon: 'receipt' },
  { id: 'studio', label: 'Studio', icon: 'studio' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

function subscribeOnline(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}
const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine);

function tabFromHash(): Tab {
  const hash = location.hash.slice(1);
  return TABS.some((t) => t.id === hash) ? (hash as Tab) : 'chat';
}

export function App() {
  const prefs = usePrefs();
  const online = useOnline();
  const [tab, setTab] = useState<Tab>(tabFromHash);
  useFixedShell(prefs.setupDone);

  // Remember the tab in the URL, and start each screen at its top (Chat at its newest message).
  useEffect(() => {
    history.replaceState(null, '', `#${tab}`);
    const main = document.getElementById('main');
    if (main) main.scrollTop = tab === 'chat' ? main.scrollHeight : 0;
  }, [tab]);

  // First visit: set up a key and model, or the offline model, before chatting.
  if (!prefs.setupDone) {
    return (
      <>
        <UpdateBanner />
        <KeySetup />
      </>
    );
  }

  const onDevice = prefs.brain === 'offline';
  // Every screen stays mounted, so the chat survives a trip to Settings. CSS shows the active one.
  const panel = (id: Tab) => `${styles.panel} ${styles[id]} ${tab === id ? styles.active : ''}`;

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <Robot size={30} />
        <h1 className={styles.title}>Hisaab</h1>
        <span key={`${prefs.brain}-${online}`} className={styles.badge} aria-live="polite">
          {!online && <Icon name="wifiOff" className={`icon ${styles.offlineIcon}`} />}
          <Icon name={onDevice ? 'cpu' : 'cloud'} />
          {onDevice ? 'On-device' : prefs.model.startsWith('gemma') ? 'Gemma' : 'Gemini'}
          {onDevice && <span className="beta">Beta</span>}
        </span>
      </header>

      <div className={styles.banners}>
        <UpdateBanner />
        <InstallBanner />
        {!online && !onDevice && (
          <div className={styles.banner} role="status">
            <Icon name="wifiOff" />
            {prefs.offlineReady ? (
              <>
                <span>You're offline. Gemini needs the internet.</span>
                <button className="btn" onClick={() => setPrefs({ brain: 'offline' })}>Switch to On-device</button>
              </>
            ) : (
              <span>You're offline. Gemini needs the internet; download the offline model next time you're online.</span>
            )}
          </div>
        )}
      </div>

      <nav className={styles.nav} aria-label="Screens">
        {TABS.map((t) => (
          <button key={t.id} className={styles.tab} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <main className={styles.main} id="main">
        <div className={`${styles.content} ${tab === 'chat' || tab === 'expenses' ? styles.split : ''}`}>
          <div className={panel('chat')}>
            <Chat onOpenSettings={() => setTab('settings')} onOpenExpenses={() => setTab('expenses')} />
          </div>
          <div className={panel('expenses')}>
            <Expenses />
          </div>
          <div className={panel('studio')}>
            <Studio />
          </div>
          <div className={panel('settings')}>
            <Settings />
          </div>
        </div>
      </main>

      <ConfirmSheet />
      <InstallSheet />
      <Toast />
    </div>
  );
}
