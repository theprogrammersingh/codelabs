// The slim bars under the header: "A new version is ready" and "Install Hisaab".
// Concept: a PWA behaves like an app. It offers to install itself, and tells you when it has updated.
import { useEffect, useState } from 'react';
import { dismissInstall, useInstall, useInstallBannerAllowed } from '../lib/install';
import { onExpenseChange } from '../lib/store';
import { applyUpdate, useUpdate } from '../lib/update';
import { Icon } from './Icons';
import { startInstall } from './InstallSheet';
import styles from './AppBanners.module.css';

export function UpdateBanner() {
  const { status, justUpdated } = useUpdate();
  const [later, setLater] = useState(false);
  const [thanks, setThanks] = useState(justUpdated);

  useEffect(() => {
    if (!thanks) return;
    const timer = setTimeout(() => setThanks(false), 4000);
    return () => clearTimeout(timer);
  }, [thanks]);

  if (thanks) {
    return (
      <div className={styles.bar} role="status">
        <Icon name="checkCircle" className={`icon ${styles.ok}`} />
        <span className={styles.text}>Hisaab is up to date.</span>
      </div>
    );
  }
  if ((status !== 'ready' && status !== 'updating') || later) return null;
  return (
    <div className={styles.bar} role="status">
      <Icon name="refresh" className={`icon ${styles.accent}`} />
      <span className={styles.text}>
        <strong>A new version of Hisaab is ready.</strong> <span className="muted">Your expenses stay; the chat starts fresh.</span>
      </span>
      <span className={styles.actions}>
        <button className="btn" onClick={() => setLater(true)} disabled={status === 'updating'}>Later</button>
        <button className="btn btn-primary" onClick={applyUpdate} disabled={status === 'updating'}>
          {status === 'updating' ? 'Updating…' : 'Update'}
        </button>
      </span>
    </div>
  );
}

const INSTALL_TEXT: Record<string, string> = {
  'in-app': 'Open Hisaab in your browser to install it.',
  default: 'Install Hisaab for one-tap access. It works offline, too.',
};

export function InstallBanner() {
  const { method } = useInstall();
  const [engaged, setEngaged] = useState(false);
  const allowed = useInstallBannerAllowed(engaged);

  // Adding an expense is the moment the app has proved useful: a fair time to offer it.
  useEffect(() => {
    return onExpenseChange((change) => {
      if (change.kind === 'added') setEngaged(true);
    });
  }, []);

  if (!allowed || method === 'installed' || method === 'unsupported') return null;
  return (
    <div className={styles.bar} role="region" aria-label="Install Hisaab">
      <Icon name="phone" className={`icon ${styles.accent}`} />
      <span className={styles.text}>{INSTALL_TEXT[method] ?? INSTALL_TEXT.default}</span>
      <span className={styles.actions}>
        <button className="btn" onClick={dismissInstall}>Not now</button>
        <button className="btn btn-primary" onClick={() => startInstall(method)}>
          {method === 'prompt' ? 'Install' : method === 'in-app' ? 'How?' : 'Show me how'}
        </button>
      </span>
    </div>
  );
}
