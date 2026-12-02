// The "Added Rs 250 · Undo" toast that appears whenever an expense is added or deleted, by you or the agent.
// Concept: feedback. When your data changes, the app tells you and lets you undo it.
import { useEffect, useState } from 'react';
import { formatRs, onExpenseChange, removeExpense, restoreExpense } from '../lib/store';
import type { Expense } from '../agent/types';
import { Icon } from './Icons';
import styles from './Toast.module.css';

type Shown = { kind: 'added' | 'deleted'; expense: Expense };

export function Toast() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(
    () =>
      onExpenseChange((change) => {
        if (change.kind === 'added' || change.kind === 'deleted') setShown({ kind: change.kind, expense: change.expense });
        if (change.kind === 'restored') setShown(null); // Undo worked; nothing left to say
      }),
    [],
  );

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), 5000);
    return () => clearTimeout(timer);
  }, [shown]);

  if (!shown) return <div className={styles.region} aria-live="polite" />;
  const { kind, expense } = shown;
  function undo() {
    if (kind === 'added') removeExpense(expense.id);
    else restoreExpense(expense.id);
    setShown(null);
  }

  return (
    <div className={styles.region} aria-live="polite">
      <div className={styles.toast} key={`${kind}-${expense.id}`}>
        <Icon name={kind === 'added' ? 'checkCircle' : 'trash'} className={`icon ${kind === 'added' ? styles.ok : ''}`} />
        <span>
          {kind === 'added' ? 'Added' : 'Deleted'} {formatRs(expense.amount)}
          <span className="visually-hidden">, {expense.note}</span>
        </span>
        <span aria-hidden="true" className="muted">·</span>
        <button className={styles.undo} onClick={undo}>
          Undo
        </button>
      </div>
    </div>
  );
}
