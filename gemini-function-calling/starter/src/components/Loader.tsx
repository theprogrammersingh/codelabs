// The waiting states: the robot with typing dots and a line saying what's happening, and a progress ring.
// Concept: show what the agent is doing right now ("Running addExpense…"), not just a spinner.
import { Robot } from './Icons';
import styles from './Loader.module.css';

export function Loader({ text }: { text: string }) {
  return (
    <div className={styles.loader} role="status">
      <Robot size={36} />
      <div>
        <span className={styles.dots} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <p key={text} className={styles.line}>
          {text}
        </p>
      </div>
    </div>
  );
}

export function ProgressRing({ loaded, total }: { loaded: number; total: number }) {
  const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
  const r = 34;
  const circumference = 2 * Math.PI * r;
  const mb = (bytes: number) => Math.round(bytes / 1_000_000);
  return (
    <div className={styles.progress}>
      <div className={styles.ring}>
        <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--line)" strokeWidth="5" />
          <circle
            cx="40" cy="40" r={r} fill="none" stroke="var(--tie-blue)" strokeWidth="5" strokeLinecap="round"
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - percent / 100)}
            transform="rotate(-90 40 40)"
          />
        </svg>
        <span className={styles.robot}>
          <Robot size={40} />
        </span>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Offline model download">
        <strong>{percent}%</strong>
        <p className="small muted">
          {mb(loaded)} MB of {total ? `${mb(total)} MB` : 'about …'}
        </p>
      </div>
    </div>
  );
}
