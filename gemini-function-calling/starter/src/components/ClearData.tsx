// Settings → Your data: delete every expense, after one "are you sure?" right on the button.
// Concept: a destructive action the user starts themselves still asks once, and says how much it removes.
import { useState } from 'react';
import { clearExpenses, useExpenses } from '../lib/store';
import { Icon } from './Icons';
import styles from './Settings.module.css';

export function ClearData() {
  const count = useExpenses().length;
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button className="btn btn-danger" onClick={() => setAsking(true)} disabled={count === 0}>
        <Icon name="trash" /> Delete all expenses
      </button>
    );
  }
  return (
    <div role="group" aria-label="Delete all expenses?" className={styles.confirm}>
      <button className="btn btn-primary" onClick={() => (clearExpenses(), setAsking(false))}>
        Yes, delete {count} {count === 1 ? 'expense' : 'expenses'}
      </button>
      <button className="btn" onClick={() => setAsking(false)} autoFocus>Cancel</button>
    </div>
  );
}
