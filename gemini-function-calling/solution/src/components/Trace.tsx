// The trace under each reply: every tool call the agent made, its arguments and its result.
// Concept: observability. You can see exactly what the agent did, call by call.
import type { CallStatus, TraceEvent } from '../agent/types';
import { Icon, type IconName } from './Icons';
import styles from './Trace.module.css';

const STATUS: Record<CallStatus, { icon: IconName; word: string }> = {
  running: { icon: 'wrench', word: 'Running' },
  done: { icon: 'check', word: 'Done' },
  error: { icon: 'error', word: 'Error' },
  blocked: { icon: 'ban', word: 'Blocked' },
  declined: { icon: 'x', word: 'You said no' },
};

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

export function Trace({ trace }: { trace: TraceEvent[] }) {
  const calls = trace.filter((e) => e.kind === 'call').length;
  if (!calls) return null; // stopped before any tool ran: nothing to show
  return (
    <details className={styles.trace}>
      <summary>
        <Icon name="wrench" className={`icon ${styles.summaryIcon}`} />
        {calls} tool {calls === 1 ? 'call' : 'calls'}, see what the agent did
      </summary>
      <ol className={styles.list}>
        {trace.map((event, i) =>
          event.kind === 'stop' ? (
            <li key={i} className={`${styles.item} ${styles.stop}`}>
              <Icon name="alert" /> {event.message}
            </li>
          ) : (
            <li key={i} className={styles.item}>
              <div className={styles.head}>
                <span className={`${styles.status} ${styles[event.status]}`}>
                  <Icon name={STATUS[event.status].icon} />
                </span>
                <code className={styles.name}>{event.name}</code>
                <span className={event.status === 'done' || event.status === 'running' ? 'visually-hidden' : styles.word}>
                  {STATUS[event.status].word}
                </span>
              </div>
              <p className="label">Arguments</p>
              <pre className={styles.pre}>{pretty(event.args)}</pre>
              {event.result && (
                <>
                  <p className="label">Result</p>
                  <pre className={styles.pre}>{pretty(event.result)}</pre>
                </>
              )}
            </li>
          ),
        )}
      </ol>
    </details>
  );
}
