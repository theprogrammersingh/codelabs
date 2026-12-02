// The offline model manager: shows the size, downloads the model on a tap, and removes it again.
// Concept: on-device AI. Download once at home, then the agent works with no internet at all.
import { useState } from 'react';
import { hasWebGPU, OFFLINE_BETA_NOTE, offlineDownloadMb, offlineModel } from '../agent/models';
import { loadOfflineModel, removeOfflineModel, stopOfflineModel } from '../agent/offline-brain';
import { offlineErrorText } from '../agent/offline-status';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Icon } from './Icons';
import { ProgressRing } from './Loader';
import styles from './Settings.module.css';

// Chrome on Android reports rough memory (0.25 to 8 GB). Under 4 GB the model often doesn't fit.
const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
const lowMemory = memoryGb !== undefined && memoryGb < 4;

type State = { kind: 'idle' } | { kind: 'downloading'; loaded: number; total: number } | { kind: 'failed'; message: string };

export function OfflineModel() {
  const { offlineReady, brain, offlineCpu, offlineCrashed } = usePrefs();
  const gpu = hasWebGPU() && !offlineCpu;
  const [state, setState] = useState<State>({ kind: 'idle' });

  // Never downloads on its own: only after this button is tapped.
  async function download() {
    setState({ kind: 'downloading', loaded: 0, total: 0 });
    try {
      await loadOfflineModel((loaded, total) => setState({ kind: 'downloading', loaded, total }), true);
      setPrefs({ offlineReady: true });
      setState({ kind: 'idle' });
    } catch (err) {
      setState({ kind: 'failed', message: offlineErrorText(err) });
    }
  }

  // Downloads the GPU version on the next tap; the CPU copy is deleted once the GPU works.
  function retryGpu() {
    stopOfflineModel();
    setPrefs({ offlineCpu: false, offlineReady: false, brain: brain === 'offline' ? 'gemini' : brain });
  }

  async function remove() {
    setState({ kind: 'idle' });
    await removeOfflineModel();
    setPrefs({ offlineReady: false, brain: brain === 'offline' ? 'gemini' : brain });
  }

  return (
    <div>
      <p>
        <strong>{offlineModel().name}</strong> <span className="beta">Beta</span>{' '}
        <span className="muted">· about {offlineDownloadMb(offlineCpu)} MB</span>
      </p>
      <p className={`small ${styles.warn}`}>{OFFLINE_BETA_NOTE}</p>
      <p className="small muted">
        Runs in your browser with {gpu ? 'WebGPU' : 'WebAssembly, on the processor'}. Best on Wi-Fi, at home, before the event.
      </p>
      {offlineCpu && hasWebGPU() && (
        <div className={styles.note}>
          <p className="small muted">This device's graphics chip couldn't run the model, so it uses the processor instead. Replies are much slower.</p>
          <button className="btn" onClick={retryGpu}>Try the graphics chip again</button>
        </div>
      )}
      {offlineCrashed && (
        <p className={`small ${styles.warn}`} role="alert">
          Last time, the page closed while the offline model was loading. That usually means this device doesn't have enough
          memory for it. Close other apps and try again, or use Gemini.
        </p>
      )}
      {lowMemory && !offlineReady && (
        <p className="small muted">
          This device reports about {memoryGb} GB of memory. The offline model needs about 4 GB, so it may not load here.
        </p>
      )}
      {state.kind === 'downloading' ? (
        <ProgressRing loaded={state.loaded} total={state.total} />
      ) : offlineReady ? (
        <p className={styles.downloaded}>
          <span className={styles.ok}>
            <Icon name="checkCircle" /> Downloaded
          </span>
          <button className="btn btn-danger" onClick={remove}>
            <Icon name="trash" /> Remove
          </button>
        </p>
      ) : (
        <button className={`btn btn-primary ${styles.offlineAction}`} onClick={download}>
          <Icon name="download" /> Download for offline use
        </button>
      )}
      {state.kind === 'failed' && (
        <div className={styles.failed} role="alert">
          <p><Icon name="error" /> {state.message}</p>
          <button className="btn" onClick={remove}>
            <Icon name="trash" /> Delete downloaded files
          </button>
        </div>
      )}
    </div>
  );
}
