// Agent Studio: change the agent without code. A persona, and one card per tool to switch it or reword it.
// Concept: the model only knows what you tell it. Change the descriptions and you change its choices.
import { useEffect, useState } from 'react';
import { declarations } from '../agent/declarations';
import { tools } from '../agent/tools';
import {
  DESCRIPTION_MAX, PERSONA_MAX, PERSONA_PRESETS, resetStudio, setPersona, setToolDescription, setToolEnabled, useStudio,
} from '../lib/studio';
import { usePrefs } from '../lib/prefs';
import { Icon } from './Icons';
import styles from './Studio.module.css';

export function Studio() {
  const studio = useStudio();
  const onDevice = usePrefs().brain === 'offline'; // the persona only reaches Gemini
  const [saved, setSaved] = useState(0); // bumps on every change to replay the "Saved" hint

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(0), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  const change = (apply: () => void) => {
    apply();
    setSaved((n) => n + 1);
  };

  return (
    <section className={styles.studio} aria-labelledby="studio-title">
      <header>
        <h2 id="studio-title">Agent Studio</h2>
        <p className="muted">Change how the agent behaves. Changes are saved on this device and apply to your next message.</p>
      </header>

      <div className={styles.card}>
        <label htmlFor="persona"><h3>Persona</h3></label>
        <p className="small muted">Extra instructions added to the end of the system instruction. Gemini only.</p>
        {onDevice && (
          <p className={`small ${styles.note}`}>Persona works with Gemini only. The on-device model ignores it and replies in English.</p>
        )}
        <div className={styles.presets}>
          {PERSONA_PRESETS.map((p) => (
            <button key={p.label} className="chip" disabled={onDevice} aria-pressed={studio.persona === p.text} onClick={() => change(() => setPersona(p.text))}>
              {p.label}
            </button>
          ))}
        </div>
        <textarea id="persona" rows={3} maxLength={PERSONA_MAX} value={studio.persona} placeholder="For example: Reply in Nepali." disabled={onDevice} onChange={(e) => change(() => setPersona(e.target.value))} />
        <p className={`small muted ${styles.count}`}>{studio.persona.length}/{PERSONA_MAX}</p>
      </div>

      <h3>Tools</h3>
      {declarations.map((d) => {
        const setting = studio.tools[d.name];
        const enabled = setting?.enabled !== false;
        const description = setting?.description ?? d.description;
        return (
          <div key={d.name} className={`${styles.card} ${enabled ? '' : styles.off}`}>
            <div className={styles.toolHead}>
              <code className={styles.toolName}>{d.name}</code>
              {tools[d.name]?.risky && (
                <span className={styles.risky}>
                  <Icon name="alert" className={`icon ${styles.small}`} /> Asks first
                </span>
              )}
              <button role="switch" aria-checked={enabled} aria-label={`Let the agent use ${d.name}`} className={styles.switch} onClick={() => change(() => setToolEnabled(d.name, !enabled))}>
                <span className={styles.knob} />
              </button>
            </div>
            <label htmlFor={`desc-${d.name}`} className="label">Description the model reads</label>
            <textarea id={`desc-${d.name}`} rows={4} maxLength={DESCRIPTION_MAX} value={description} placeholder={d.description} disabled={!enabled} onChange={(e) => change(() => setToolDescription(d.name, e.target.value))} />
            <p className={`small muted ${styles.count}`}>{description.length}/{DESCRIPTION_MAX}</p>
          </div>
        );
      })}

      <button className="btn" onClick={() => change(resetStudio)}>
        <Icon name="reset" /> Reset Studio
      </button>

      <p className={styles.hint} aria-live="polite">
        {saved > 0 && (
          <span key={saved}>
            <Icon name="checkCircle" className={`icon ${styles.ok}`} /> Saved, applies to your next message
          </span>
        )}
      </p>
    </section>
  );
}
