// The card for getSummary: the total, then one bar per category, longest first.
// Concept: generative UI. The app worked out the numbers; this card draws them instead of the model describing them.
import { formatDay, formatRs } from '../lib/store';
import type { CardProps } from './ToolCards';
import styles from './ToolCards.module.css';

export function SummaryCard({ result }: CardProps) {
  const byCategory = Object.entries((result.byCategory as Record<string, number> | undefined) ?? {}).sort((a, b) => b[1] - a[1]);
  const total = Number(result.total ?? 0);
  const period = String(result.period ?? 'all time');
  if (!byCategory.length) return null;
  const largest = byCategory[0][1];
  return (
    <div className={styles.bars}>
      <p>
        <strong className={styles.amount}>{formatRs(total)}</strong>{' '}
        <span className="muted small">{period === 'all time' ? 'in total' : formatDay(period).toLowerCase()} · {Number(result.count ?? 0)} expenses</span>
      </p>
      {byCategory.map(([category, amount]) => (
        <div key={category} className={styles.bar}>
          <span className="small">{category}</span>
          <span className={styles.track}>
            <span className={styles.fill} style={{ width: `${(amount / largest) * 100}%` }} />
          </span>
          <span className={`small ${styles.amount}`}>{formatRs(amount)}</span>
        </div>
      ))}
    </div>
  );
}
