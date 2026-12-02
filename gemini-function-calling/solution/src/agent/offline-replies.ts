// Ready-made replies for the offline brain once a tool has run: confirmations, lists and totals.
// Concept: a hybrid agent. The small model chooses the action; plain code reports what happened.
import { formatDay, formatRs } from '../lib/store';
import type { Turn } from './types';

type Result = Record<string, unknown>;
type Brief = { amount: number; category: string; note: string; date: string };

const isBrief = (value: unknown): value is Brief =>
  typeof value === 'object' && value !== null && typeof (value as Brief).amount === 'number';

function replyFor(name: string, result: Result): string | null {
  if (typeof result.error === 'string') {
    // The user said no: nothing more to work out. Other errors go back to the model to handle.
    return result.error.startsWith('The user said no') ? "Okay, I didn't do that." : null;
  }
  if (name === 'addExpense' && isBrief(result.expense)) {
    const { amount, note, category, date } = result.expense;
    const day = formatDay(date);
    const when = day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`;
    return `Added ${formatRs(amount)} for ${note} (${category}), ${when}.`;
  }
  if (name === 'deleteExpense' && isBrief(result.deleted)) {
    return `Deleted ${result.deleted.note}, ${formatRs(result.deleted.amount)}.`;
  }
  if (name === 'shareSummary' && result.ok) return 'Shared.';
  return null; // e.g. listExpenses: the model may still need to act on the list
}

// The last turn holds the tool results. A reply only when every result has one.
export function quickReply(last: Turn | undefined): string | null {
  const results = (last?.parts ?? []).map((part) => part.functionResponse).filter((r) => r !== undefined);
  if (!results.length) return null;
  const replies = results.map((r) => replyFor(r.name ?? '', (r.response ?? {}) as Result));
  return replies.every((text) => text !== null) ? replies.join(' ') : null;
}

// "today", "yesterday" or "28 Nov"
const dayWord = (date: string) => {
  const day = formatDay(date);
  return day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day;
};

// Lists and totals: words from the tool's own numbers, which a small model would garble.
function describe(result: Result): string | null {
  if (Array.isArray(result.expenses)) {
    const list = result.expenses.filter(isBrief);
    if (!list.length) return "You haven't added any expenses yet.";
    const shown = list.slice(0, 5).map((e) => `${e.note} ${formatRs(e.amount)} (${dayWord(e.date)})`).join(', ');
    return `You have ${result.count ?? list.length} expenses. Latest: ${shown}.`;
  }
  if (typeof result.total === 'number' && typeof result.byCategory === 'object' && result.byCategory) {
    const parts = Object.entries(result.byCategory as Record<string, number>).map(([c, n]) => `${c} ${formatRs(n)}`);
    const day = dayWord(String(result.period));
    const period = result.period === 'all time' ? 'in total' : /^(today|yesterday)$/.test(day) ? day : `on ${day}`;
    return `You spent ${formatRs(result.total)} ${period}${parts.length ? `: ${parts.join(', ')}` : ''}.`;
  }
  return null;
}

// The model answered in words after reading a list or a total: show the real numbers instead.
export function resultReply(last: Turn | undefined): string | null {
  const results = (last?.parts ?? []).map((part) => part.functionResponse?.response).filter((r) => r !== undefined);
  const lines = results.map((r) => describe(r as Result)).filter((t): t is string => t !== null);
  return lines.length ? lines.join(' ') : null;
}
