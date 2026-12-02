// The sheet for adding or editing an expense by hand, with the same limits the agent's tools enforce.
// Concept: the agent is one way in, not the only one. The app's own UI changes the same store.
import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, type Category, type Expense } from '../agent/types';
import { addExpense, localDate, removeExpense, updateExpense } from '../lib/store';
import { Icon } from './Icons';
import styles from './ExpenseForm.module.css';

// `expense` is the one being edited; null opens an empty form for a new one.
type Props = { expense: Expense | null; onClose: () => void };

export function ExpenseForm({ expense, onClose }: Props) {
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [note, setNote] = useState(expense?.note ?? '');
  const [category, setCategory] = useState<Category>(expense?.category ?? 'food');
  const [date, setDate] = useState(expense?.date ?? localDate());
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
  }, []);

  // The browser checks the fields (required, min, max, maxLength) before this runs.
  function save(event: React.FormEvent) {
    event.preventDefault();
    const changes = { amount: Math.round(Number(amount) * 100) / 100, note: note.trim(), category, date };
    if (expense) updateExpense(expense.id, changes);
    else addExpense(changes);
    onClose();
  }

  function remove() {
    if (expense) removeExpense(expense.id);
    onClose();
  }

  return (
    <div className={styles.backdrop} onKeyDown={(e) => e.key === 'Escape' && onClose()} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className={styles.sheet} onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="expense-form-title">
        <h2 id="expense-form-title">{expense ? 'Edit expense' : 'Add expense'}</h2>
        <label className={styles.field}>
          <span className="label">Amount (Rs)</span>
          <input ref={first} type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span className="label">What for</span>
          <input type="text" maxLength={60} required placeholder="Lunch, bus fare…" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className={styles.row}>
          <label className={styles.field}>
            <span className="label">Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className={styles.field}>
            <span className="label">Date</span>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <div className={styles.actions}>
          {expense && (
            <button type="button" className="btn btn-ghost btn-danger" onClick={remove}>
              <Icon name="trash" /> Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{expense ? 'Save' : 'Add'}</button>
        </div>
      </form>
    </div>
  );
}
