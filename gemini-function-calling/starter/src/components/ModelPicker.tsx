// The model picker: the free Gemini and Gemma models your key can use, all with function calling.
// Concept: capabilities are checked live, so the list stays current as Google ships new models.
import { useEffect, useState } from 'react';
import { DEFAULT_MODEL, fetchAvailableModels, type Availability } from '../agent/models';
import { setPrefs, usePrefs } from '../lib/prefs';
import { Icon } from './Icons';
import styles from './ModelPicker.module.css';

export type ModelState = Availability | 'loading' | 'no-key';

// One request per key per visit; a failed check can be retried.
const checks = new Map<string, Promise<Availability>>();

export function useModels(key: string): [ModelState, () => void] {
  const [state, setState] = useState<ModelState>(key ? 'loading' : 'no-key');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) {
      setState('no-key');
      return;
    }
    let current = true;
    setState('loading');
    if (!checks.has(key)) checks.set(key, fetchAvailableModels(key));
    checks.get(key)!.then((result) => {
      if (!result.ok) checks.delete(key);
      if (current) setState(result);
    });
    return () => {
      current = false;
    };
  }, [key, attempt]);

  return [state, () => setAttempt((n) => n + 1)];
}

export function ModelPicker({ state, onRetry }: { state: ModelState; onRetry: () => void }) {
  const { model } = usePrefs();
  const models = typeof state === 'object' && state.ok ? state.models : [];

  // Keep a model that's on the list selected: the saved one, else the recommended one, else the first.
  useEffect(() => {
    if (!models.length || models.some((m) => m.id === model)) return;
    setPrefs({ model: models.find((m) => m.id === DEFAULT_MODEL)?.id ?? models[0].id });
  }, [models, model]);

  if (state === 'no-key') return <p className="small muted">Save your key first. Then you'll see the models it can use.</p>;
  if (state === 'loading') return <p className="small muted" role="status">Checking which models your key can use…</p>;
  if (!state.ok || !models.length) {
    return (
      <div className={styles.problem} role="alert">
        <p>
          <Icon name="error" /> {state.ok ? 'Your key has no free models with function calling right now.' : state.message}
        </p>
        <button className="btn" onClick={onRetry}>
          <Icon name="reset" /> Try again
        </button>
      </div>
    );
  }

  return (
    <fieldset className={styles.picker}>
      <legend className="visually-hidden">Gemini model</legend>
      <p className="small muted">
        {models.length} free {models.length === 1 ? 'model' : 'models'} with function calling. Free-tier limits differ by model;
        if you hit one, pick another model, such as a Flash-Lite.
      </p>
      {models.map((m) => (
        <label key={m.id} className={styles.option}>
          <input type="radio" name="model" value={m.id} checked={m.id === model} onChange={() => setPrefs({ model: m.id })} />
          <span className={styles.text}>
            <span className={styles.name}>
              {m.label}
              {m.id === DEFAULT_MODEL && <span className={styles.tag}>Recommended</span>}
              {m.id.startsWith('gemma') && <span className={styles.tag}>Open model</span>}
            </span>
            <span className="small muted">{m.note}</span>
            <code className={styles.id}>{m.id}</code>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
