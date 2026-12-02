// The confirmation sheet: risky tools wait here until the user taps Yes or No.
// Concept: human in the loop. The app shows this sheet, never the model, so it can't be skipped.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Icon } from './Icons';
import styles from './ConfirmSheet.module.css';

type Request = { name: string; change: string; answer: (yes: boolean) => void };
let current: Request | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

// Called by the agent loop (through runTool). Resolves when the user answers.
export function askToConfirm(name: string, change: string): Promise<boolean> {
  return new Promise((resolve) => {
    current = {
      name,
      change,
      answer: (yes) => {
        current = null;
        notify();
        resolve(yes);
      },
    };
    navigator.vibrate?.(30); // a short buzz on Android
    notify();
  });
}

// Stop while the sheet is open counts as "no".
export function cancelConfirm() {
  current?.answer(false);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function ConfirmSheet() {
  const request = useSyncExternalStore(subscribe, () => current);
  const sheet = useRef<HTMLDivElement>(null);
  const noButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (request) noButton.current?.focus();
  }, [request]);

  if (!request) return null;

  // Keep keyboard focus inside the sheet; Escape counts as No.
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') request?.answer(false);
    if (event.key !== 'Tab') return;
    const buttons = sheet.current?.querySelectorAll('button') ?? [];
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div className={styles.backdrop} onKeyDown={onKeyDown}>
      <div ref={sheet} className={styles.sheet} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-change">
        <p className={styles.warning}>
          <Icon name="alert" /> Needs your OK
        </p>
        <h2 id="confirm-title">The agent wants to do something risky</h2>
        <p className={styles.tool}>
          <code>{request.name}</code>
        </p>
        <p id="confirm-change" className={styles.change}>
          {request.change}
        </p>
        <div className={styles.actions}>
          <button ref={noButton} className="btn" onClick={() => request.answer(false)}>
            No, cancel
          </button>
          <button className="btn btn-primary" onClick={() => request.answer(true)}>
            Yes, do it
          </button>
        </div>
      </div>
    </div>
  );
}
