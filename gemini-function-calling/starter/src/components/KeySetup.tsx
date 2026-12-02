// The setup screen: your own free Gemini key and a model, or the offline model, before the first chat.
// Concept: bring your own key, or bring your own brain. Either way, nobody else pays for your requests.
import { useState } from 'react';
import { AI_STUDIO_URL, forgetKey, looksLikeKey, maskKey, saveKey, useKey } from '../lib/key';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Icon, Robot } from './Icons';
import { ModelPicker, useModels } from './ModelPicker';
import { OfflineModel } from './OfflineModel';
import styles from './KeySetup.module.css';

export function KeyForm() {
  const key = useKey();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState('');

  if (key) {
    return (
      <div className={styles.saved}>
        <p>
          <Icon name="key" /> <span className="mono">{maskKey(key)}</span>
        </p>
        <button className="btn btn-danger" onClick={forgetKey}>
          Forget key
        </button>
      </div>
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!looksLikeKey(draft)) {
      setProblem("That doesn't look like a Gemini API key. Copy the whole key from AI Studio and paste it here.");
      return;
    }
    saveKey(draft);
    setDraft('');
    setProblem('');
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label htmlFor="gemini-key" className="visually-hidden">Gemini API key</label>
      <div className={styles.row}>
        <input
          id="gemini-key" type="password" value={draft} onChange={(e) => setDraft(e.target.value)}
          placeholder="Paste your key" autoComplete="off" spellCheck={false} aria-describedby="key-help key-problem"
        />
        <button className="btn btn-primary" disabled={!draft.trim()}>Save</button>
      </div>
      {problem && (
        <p id="key-problem" className={styles.problem}>
          <Icon name="error" /> {problem}
        </p>
      )}
      <p id="key-help" className="small muted">
        Use a free key from AI Studio. Anyone with access to this browser can read it, so don't use a key you use elsewhere.
        The key is stored only in this browser and sent only to the Gemini API.
      </p>
      <a className="small" href={AI_STUDIO_URL} target="_blank" rel="noreferrer">
        Get a free key at aistudio.google.com/apikey <Icon name="external" className={`icon ${styles.inline}`} />
      </a>
    </form>
  );
}

export function KeySetup() {
  const key = useKey();
  const { model, offlineReady } = usePrefs();
  const [models, retry] = useModels(key);
  // Chatting with Gemini needs a saved key and a model from that key's own list.
  const canStart = typeof models === 'object' && models.ok && models.models.some((m) => m.id === model);

  return (
    <main className={styles.setup}>
      <header className={styles.intro}>
        <Robot size={64} />
        <h1>Set up Hisaab</h1>
        <p className="muted">Choose how the agent thinks: with Google's free models online, with a small model on this device, or both.</p>
      </header>

      <section className={styles.card} aria-labelledby="online-title">
        <p className="label">Online · recommended</p>
        <h2 id="online-title">Use Google's free models</h2>
        <h3>1. Your Gemini API key</h3>
        <p className="small muted">
          Open <a href={AI_STUDIO_URL} target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>, tap <strong>Create API key</strong>, copy it and paste it here.
        </p>
        <KeyForm />
        <h3>2. Choose a model</h3>
        <ModelPicker state={models} onRetry={retry} />
        <button className="btn btn-primary" disabled={!canStart} onClick={() => setPrefs({ brain: 'gemini', setupDone: true })}>
          <Icon name="chat" /> Start chatting
        </button>
      </section>

      <p className={styles.or} aria-hidden="true">or</p>

      <section className={styles.card} aria-labelledby="offline-title">
        <p className="label">Offline · no key needed</p>
        <h2 id="offline-title">Run a model on this device</h2>
        <OfflineModel />
        {offlineReady && (
          <button className="btn btn-primary" onClick={() => setPrefs({ brain: 'offline', setupDone: true })}>
            <Icon name="cpu" /> Start offline
          </button>
        )}
      </section>

      <p className="small muted">You can change the key, the model and the brain any time in Settings.</p>
    </main>
  );
}
