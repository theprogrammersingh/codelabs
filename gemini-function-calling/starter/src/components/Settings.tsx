// Settings: your Gemini key and model, the brain switch, the offline model, the app itself, and your data.
// Concept: one place for everything that stays on this device, including the key.
import { useKey } from '../lib/key';
import { setPrefs, usePrefs, type BrainId } from '../lib/prefs';
import { AppCard } from './AppCard';
import { ClearData } from './ClearData';
import { Icon, type IconName } from './Icons';
import { KeyForm } from './KeySetup';
import { ModelPicker, useModels } from './ModelPicker';
import { OfflineModel } from './OfflineModel';
import styles from './Settings.module.css';

const BRAINS: { id: BrainId; label: string; icon: IconName }[] = [
  { id: 'gemini', label: 'Gemini (online)', icon: 'cloud' },
  { id: 'offline', label: 'On-device (offline)', icon: 'cpu' },
];

export function Settings() {
  const prefs = usePrefs();
  const [models, retryModels] = useModels(useKey());
  const base = import.meta.env.BASE_URL;

  return (
    <section className={styles.settings} aria-labelledby="settings-title">
      <h2 id="settings-title">Settings</h2>

      <div className={styles.card}>
        <h3>Your Gemini key</h3>
        <KeyForm />
      </div>

      <div className={styles.card}>
        <h3>Model</h3>
        <ModelPicker state={models} onRetry={retryModels} />
      </div>

      <div className={styles.card}>
        <h3 id="brain-label">Brain</h3>
        <div className={styles.segmented} role="radiogroup" aria-labelledby="brain-label">
          {BRAINS.map((b) => {
            const unavailable = b.id === 'offline' && !prefs.offlineReady;
            return (
              <button key={b.id} role="radio" aria-checked={prefs.brain === b.id} disabled={unavailable} onClick={() => setPrefs({ brain: b.id })}>
                <Icon name={b.icon} /> {b.label}
                {b.id === 'offline' && <span className="beta">Beta</span>}
              </button>
            );
          })}
        </div>
        {!prefs.offlineReady && <p className="small muted">Download the offline model below to use On-device.</p>}
      </div>

      <div className={styles.card}>
        <h3>Offline model</h3>
        <OfflineModel />
      </div>

      <AppCard />

      <div className={styles.card}>
        <h3>Your data</h3>
        <p className="small muted">
          Expenses, Studio settings and your key are stored only in this browser. In Gemini mode, the conversation, including
          any expenses the agent lists, is sent to Google's Gemini API under your key. In On-device mode nothing leaves this device.
        </p>
        <ClearData />
      </div>

      <footer className={styles.footer}>
        <div className={styles.credit}>
          <p className="label">Developed by</p>
          <a href="https://programmersingh.dev" target="_blank" rel="noreferrer">
            <picture>
              <source srcSet={`${base}brand/programmersingh-on-light.svg`} media="(prefers-color-scheme: light)" />
              <img src={`${base}brand/programmersingh-on-dark.svg`} alt="programmersingh" width="181" height="40" loading="lazy" />
            </picture>
          </a>
        </div>
        <div className={styles.credit}>
          <p className="label">Powered by</p>
          <picture>
            <source srcSet={`${base}bpn/bpn-horizontal-on-light.svg`} media="(prefers-color-scheme: light)" />
            <img src={`${base}bpn/bpn-horizontal-on-dark.svg`} alt="Be Programming Nerd" width="168" height="34" loading="lazy" />
          </picture>
          <p className="tagline">succeed &amp; help others succeed</p>
        </div>
        <p className="small muted">
          <a href={base}>About Hisaab</a> · <a href="https://github.com/theprogrammersingh/hisaab">Source code</a>
        </p>
      </footer>
    </section>
  );
}
