// Expenses, saved in localStorage on this device, plus small helpers for dates and rupees.
// Concept: the app's own data. Tools read and change it; the model never touches it directly.
import { persisted } from './persisted';
import type { Expense } from '../agent/types';

const pad = (n: number) => String(n).padStart(2, '0');

// Today (or a day before/after) as YYYY-MM-DD in the user's own time zone.
export function localDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatRs(amount: number): string {
  return `Rs ${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDay(date: string): string {
  if (date === localDate()) return 'Today';
  if (date === localDate(-1)) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// A new install starts empty: every expense in the list is one the user (or the agent) added.
const expenses = persisted<Expense[]>('hisaab.expenses', () => []);
export const useExpenses = expenses.use;
export const getExpenses = expenses.get;

export function newestFirst(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

// Other parts of the app (the "Added" toast) listen for changes here.
type Change = { kind: 'added' | 'updated' | 'deleted' | 'restored'; expense: Expense };
const changeListeners = new Set<(change: Change) => void>();
export function onExpenseChange(listener: (change: Change) => void) {
  changeListeners.add(listener);
  return () => void changeListeners.delete(listener);
}

// A UUID never repeats. Models see only its first 8 characters (shortId), which are easy to copy back
// exactly; findExpense turns those back into the expense.
function newId(): string {
  return crypto.randomUUID();
}

export const shortId = (id: string) => id.slice(0, 8);

// An exact id, or the one expense whose id starts with this text. null when none or several match.
export function findExpense(idOrPrefix: string): Expense | null {
  const all = expenses.get();
  const exact = all.find((e) => e.id === idOrPrefix);
  if (exact || idOrPrefix.length < 4) return exact ?? null;
  const matches = all.filter((e) => e.id.startsWith(idOrPrefix));
  return matches.length === 1 ? matches[0] : null;
}

export function addExpense(input: Omit<Expense, 'id' | 'createdAt'>): Expense {
  const expense: Expense = { ...input, id: newId(), createdAt: Date.now() };
  expenses.set([expense, ...expenses.get()]);
  changeListeners.forEach((listener) => listener({ kind: 'added', expense }));
  return expense;
}

// An edit from the Expenses screen. The id and createdAt stay, so the list keeps its order.
export function updateExpense(id: string, changes: Omit<Expense, 'id' | 'createdAt'>): Expense | null {
  const found = expenses.get().find((e) => e.id === id);
  if (!found) return null;
  const expense: Expense = { ...found, ...changes };
  expenses.set(expenses.get().map((e) => (e.id === id ? expense : e)));
  changeListeners.forEach((listener) => listener({ kind: 'updated', expense }));
  return expense;
}

// Deleted this session, so Undo can bring them back exactly as they were.
const trash = new Map<string, Expense>();

export function removeExpense(id: string): Expense | null {
  const found = expenses.get().find((e) => e.id === id) ?? null;
  if (!found) return null;
  trash.set(found.id, found);
  expenses.set(expenses.get().filter((e) => e.id !== id));
  changeListeners.forEach((listener) => listener({ kind: 'deleted', expense: found }));
  return found;
}

// Undo for a delete (full or short id): the same expense comes back with its own id and date.
export function restoreExpense(idOrPrefix: string): Expense | null {
  const expense = [...trash.values()].find((e) => e.id === idOrPrefix || e.id.startsWith(idOrPrefix));
  if (!expense || expenses.get().some((e) => e.id === expense.id)) return null;
  trash.delete(expense.id);
  expenses.set([expense, ...expenses.get()]);
  changeListeners.forEach((listener) => listener({ kind: 'restored', expense }));
  return expense;
}

// Settings → Delete all expenses. Kept in the trash too, so nothing is lost by a mis-tap this session.
export function clearExpenses() {
  expenses.get().forEach((e) => trash.set(e.id, e));
  expenses.set([]);
}
