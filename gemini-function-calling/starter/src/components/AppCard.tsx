// Settings card for the app itself: install it, see the version, and check for updates.
// Concept: the PWA controls in one place, always reachable even after "Not now".
import { useInstall } from '../lib/install';
import { applyUpdate, checkForUpdate, useUpdate, versionLabel } from '../lib/update';
import { Icon } from './Icons';
import { startInstall } from './InstallSheet';
import styles from './Settings.module.css';

const UPDATE_TEXT = {
  current: 'You have the latest version.',
  checking: 'Checking for updates…',
  downloading: 'Downloading the new version…',
  ready: 'A new version is ready.',
  updating: 'Updating…',
};

function InstallRow() {
  const { method, browser } = useInstall();
  if (method === 'installed') {
    return <p className={styles.ok}><Icon name="checkCircle" /> Installed. You're using the app version.</p>;
  }
  if (method === 'unsupported') {
    return (
      <>
        <p className="small muted">{browser} on a computer can't install web apps. Hisaab works the same in this tab.</p>
        <button className="btn" onClick={() => startInstall(method)}>Other ways to install</button>
      </>
    );
  }
  return (
    <>
      <p className="small muted">Add Hisaab to your home screen or dock. It opens full screen, like an app, and works offline.</p>
      <button className="btn" onClick={() => startInstall(method)}>
        <Icon name="download" /> {method === 'prompt' ? 'Install app' : 'How to install'}
      </button>
    </>
  );
}

export function AppCard() {
  const { status } = useUpdate();
  const offline = !navigator.onLine;
  return (
    <div className={styles.card}>
      <h3>App</h3>
      <InstallRow />
      <p className="small muted">
        Version {versionLabel()} · {offline && status === 'current' ? 'Connect to the internet to check for updates.' : UPDATE_TEXT[status]}
      </p>
      {status === 'ready' || status === 'updating' ? (
        <button className="btn btn-primary" onClick={applyUpdate} disabled={status === 'updating'}>
          <Icon name="refresh" /> Update now
        </button>
      ) : (
        <button className="btn" onClick={() => checkForUpdate(true)} disabled={status !== 'current' || offline || !import.meta.env.PROD}>
          <Icon name="refresh" /> Check for updates
        </button>
      )}
    </div>
  );
}
