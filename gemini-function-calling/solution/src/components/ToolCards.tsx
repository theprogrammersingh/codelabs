// Live cards under the agent's reply, one for each tool that ran: the expense it added, the list it found, and so on.
// Concept: generative UI. The model picks the tool; the app picks the component that shows its result.
import type { ReactNode } from 'react';
import type { TraceEvent, ToolResult } from '../agent/types';
import { formatDay, formatRs, removeExpense, restoreExpense, useExpenses } from '../lib/store';
import { askToConfirm } from './ConfirmSheet';
import { Icon } from './Icons';
import { SummaryCard } from './SummaryCard';
import styles from './ToolCards.module.css';

// What a tool result says about one expense. Its id is the short one the model saw.
export type Row = { id: string; amount: number; category: string; note: string; date: string };
export type CardProps = { args: Record<string, unknown>; result: ToolResult; onOpenExpenses: () => void };

// The card for each tool. A tool with no card here shows only the reply text.
const CARDS: Record<string, (props: CardProps) => ReactNode> = {
  addExpense: ({ result }) => <AddedCard row={result.expense as Row} />,
  listExpenses: ({ result, onOpenExpenses }) => <ListCard result={result} onOpenExpenses={onOpenExpenses} />,
  deleteExpense: ({ result }) => <DeletedCard row={result.deleted as Row} />,
  shareSummary: ({ args }) => <p className={styles.card}><Icon name="share" /> Shared: “{String(args.text ?? '')}”</p>,
  // 🛠 YOUR CHANGE GOES HERE (bonus): give your new tool a card, e.g. getSummary: (props) => <SummaryCard {...props} />.
  getSummary: (props) => <SummaryCard {...props} />,
};

// The live version of an expense a tool reported (edits included), or undefined once it's gone.
function useLive(row: Row) {
  return useExpenses().find((e) => e.id.startsWith(row.id));
}

function Line({ row }: { row: Row }) {
  return (
    <span className={styles.line}>
      <span className={styles.note}>{row.note}</span>
      <span className="muted small">{row.category} · {formatDay(row.date)}</span>
    </span>
  );
}

function AddedCard({ row }: { row: Row }) {
  const live = useLive(row);
  const shown = live ?? row;
  return (
    <div className={`${styles.card} ${live ? '' : styles.gone}`}>
      <Icon name={live ? 'checkCircle' : 'undo'} className={`icon ${live ? styles.ok : ''}`} />
      <Line row={shown} />
      <strong className={styles.amount}>{formatRs(shown.amount)}</strong>
      {live ? <button className="btn btn-ghost" onClick={() => removeExpense(live.id)}>Undo</button> : <span className="muted small">Removed</span>}
    </div>
  );
}

function DeletedCard({ row }: { row: Row }) {
  const live = useLive(row);
  return (
    <div className={`${styles.card} ${live ? '' : styles.gone}`}>
      <Icon name={live ? 'checkCircle' : 'trash'} className="icon" />
      <Line row={row} />
      <strong className={styles.amount}>{formatRs(row.amount)}</strong>
      {live ? <span className="muted small">Restored</span> : <button className="btn btn-ghost" onClick={() => restoreExpense(row.id)}>Undo</button>}
    </div>
  );
}

function ListRow({ row }: { row: Row }) {
  const live = useLive(row);
  const shown = live ?? row;
  async function remove() {
    if (live && (await askToConfirm('deleteExpense', `Delete “${live.note}”, ${formatRs(live.amount)} (${live.category}, ${formatDay(live.date)})`))) {
      removeExpense(live.id);
    }
  }
  return (
    <li className={`${styles.row} ${live ? '' : styles.gone}`}>
      <Line row={shown} />
      <strong className={styles.amount}>{formatRs(shown.amount)}</strong>
      <button className="btn btn-ghost btn-danger" onClick={remove} disabled={!live} aria-label={`Delete ${row.note}`}>
        <Icon name="trash" />
      </button>
    </li>
  );
}

function ListCard({ result, onOpenExpenses }: { result: ToolResult; onOpenExpenses: () => void }) {
  const rows = (result.expenses as Row[] | undefined) ?? [];
  if (!rows.length) return null;
  return (
    <div className={styles.list}>
      <ul>{rows.slice(0, 5).map((row) => <ListRow key={row.id} row={row} />)}</ul>
      <button className="btn btn-ghost" onClick={onOpenExpenses}>
        <Icon name="receipt" /> Open Expenses ({Number(result.count ?? rows.length)})
      </button>
    </div>
  );
}

// Successful calls only. A list that only served to find what to delete isn't shown.
export function ToolCards({ trace, onOpenExpenses }: { trace: TraceEvent[]; onOpenExpenses: () => void }) {
  const done = trace.filter((t) => t.kind === 'call' && t.status === 'done' && CARDS[t.name]);
  const deleted = done.some((t) => t.kind === 'call' && t.name === 'deleteExpense');
  const shown = done.filter((t) => !(deleted && t.kind === 'call' && t.name === 'listExpenses'));
  if (!shown.length) return null;
  return (
    <div className={styles.cards}>
      {shown.map((t, i) => t.kind === 'call' && <div key={i}>{CARDS[t.name]({ args: t.args, result: t.result ?? {}, onOpenExpenses })}</div>)}
    </div>
  );
}
