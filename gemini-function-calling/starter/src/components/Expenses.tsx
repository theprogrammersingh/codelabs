// The Expenses screen: every saved expense with a running total. Add, edit or delete by hand; updates live as the agent works.
// Concept: the app's own UI and the agent share one store, so both always show the same data.
import { useEffect, useRef, useState } from 'react';
import { formatDay, formatRs, newestFirst, removeExpense, useExpenses } from '../lib/store';
import type { Expense } from '../agent/types';
import { ExpenseForm } from './ExpenseForm';
import { Icon } from './Icons';
import styles from './Expenses.module.css';

// The total counts up to its new value instead of jumping.
function useCountUp(target: number): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target;
      setShown(target);
      return;
    }
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - began) / 250);
      setShown(Math.round(start + (target - start) * t));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    from.current = target;
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

export function Expenses() {
  const expenses = newestFirst(useExpenses());
  const total = useCountUp(expenses.reduce((sum, e) => sum + e.amount, 0));
  const [leaving, setLeaving] = useState<string | null>(null);
  const [form, setForm] = useState<{ expense: Expense | null } | null>(null); // null: the form is closed
  const firstIds = useRef(new Set(expenses.map((e) => e.id))); // rows already here don't slide in

  function remove(id: string) {
    setLeaving(id); // collapse and fade out first, then delete
    setTimeout(() => {
      removeExpense(id);
      setLeaving(null);
    }, 200);
  }

  return (
    <section className={styles.panel} aria-labelledby="expenses-title">
      <header className={styles.header}>
        <div className={styles.title}>
          <h2 id="expenses-title">Expenses</h2>
          <button className="btn btn-primary" onClick={() => setForm({ expense: null })}>
            <Icon name="plus" /> Add
          </button>
        </div>
        <p className={styles.total}>
          <span className="label">Total</span>
          <strong aria-live="polite">{formatRs(total)}</strong>
        </p>
      </header>
      {expenses.length === 0 ? (
        <p className="muted">No expenses yet. Tap Add, or tell the agent “I paid 120 for a bus”.</p>
      ) : (
        <ul className={styles.list}>
          {expenses.map((e) => (
            <li
              key={e.id}
              className={`${styles.row} ${firstIds.current.has(e.id) ? '' : styles.new} ${leaving === e.id ? styles.leaving : ''}`}
            >
              <button className={styles.main} onClick={() => setForm({ expense: e })} aria-label={`Edit ${e.note}, ${formatRs(e.amount)}`}>
                <span className={styles.note}>{e.note}</span>
                <span className="small muted">
                  <span className={styles.tag}>{e.category}</span> {formatDay(e.date)}
                </span>
              </button>
              <p className={styles.amount}>{formatRs(e.amount)}</p>
              <button className={`btn btn-ghost btn-danger ${styles.delete}`} onClick={() => remove(e.id)} aria-label={`Delete ${e.note}, ${formatRs(e.amount)}`}>
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {form && <ExpenseForm expense={form.expense} onClose={() => setForm(null)} />}
    </section>
  );
}
