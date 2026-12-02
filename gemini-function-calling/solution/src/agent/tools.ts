// What the app does: one plain function per tool, and runTool, which guards every call.
// Concept: the model only asks. This code checks the arguments and does the work, in the browser.
import { CATEGORIES, type Args, type Category, type Expense, type Tool, type ToolCall, type ToolResult } from './types';
import * as store from '../lib/store';

// We validate every argument here because the model's output is untrusted.
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isCategory = (value: string): value is Category => (CATEGORIES as readonly string[]).includes(value);
// Models get the short id: 8 characters copy back reliably, a full UUID often doesn't.
const brief = ({ id, amount, category, note, date }: Expense) => ({ id: store.shortId(id), amount, category, note, date });

function addExpense(args: Args): ToolResult {
  const amount = Number(args.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    return { error: 'amount must be a number above 0 and at most 1,000,000. Ask the user for the amount.' };
  }
  const category = String(args.category ?? '').toLowerCase();
  if (!isCategory(category)) return { error: `category must be one of: ${CATEGORIES.join(', ')}` };
  const note = String(args.note ?? '').trim();
  if (note.length > 60) return { error: 'note must be 60 characters or fewer.' };
  const date = args.date ? String(args.date) : store.localDate();
  if (!isDate(date)) return { error: 'date must be a real date written as YYYY-MM-DD.' };
  const expense = store.addExpense({ amount: Math.round(amount * 100) / 100, category, note: note || category, date });
  return { ok: true, expense: brief(expense) };
}

function listExpenses(args: Args): ToolResult {
  const category = args.category ? String(args.category).toLowerCase() : '';
  if (category && !isCategory(category)) return { error: `category must be one of: ${CATEGORIES.join(', ')}` };
  const all = store.newestFirst(store.getExpenses()).filter((e) => !category || e.category === category);
  return { count: all.length, expenses: all.slice(0, 30).map(brief) };
}

function deleteExpense(args: Args): ToolResult {
  const id = String(args.id ?? '');
  const found = store.findExpense(id);
  const deleted = found && store.removeExpense(found.id);
  if (!deleted) return { error: `No expense has the id "${id}". Call listExpenses to find the right id.` };
  return { ok: true, deleted: brief(deleted) };
}

function getSummary(args: Args): ToolResult {
  const date = args.date ? String(args.date) : '';
  if (date && !isDate(date)) return { error: 'date must be written as YYYY-MM-DD.' };
  const list = store.getExpenses().filter((e) => !date || e.date === date);
  const byCategory: Record<string, number> = {};
  for (const e of list) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  const total = list.reduce((sum, e) => sum + e.amount, 0);
  return { period: date || 'all time', total, count: list.length, byCategory };
}

async function shareSummary(args: Args): Promise<ToolResult> {
  const text = String(args.text ?? '').trim();
  if (!text || text.length > 300) return { error: 'text must be between 1 and 300 characters.' };
  if (!navigator.share) return { error: 'Sharing is not available here. It needs https and a browser with a share sheet.' };
  try {
    await navigator.share({ title: 'Hisaab', text });
    return { ok: true };
  } catch {
    return { error: 'The share sheet was closed without sharing.' };
  }
}

// The exact change, in words, for the confirmation sheet. null means "nothing to confirm".
function previewDelete(args: Args): string | null {
  const e = store.findExpense(String(args.id ?? ''));
  return e ? `Delete “${e.note}”, ${store.formatRs(e.amount)} (${e.category}, ${store.formatDay(e.date)})` : null;
}

export const tools: Record<string, Tool> = {
  addExpense: { risky: false, run: addExpense },
  listExpenses: { risky: false, run: listExpenses },
  deleteExpense: { risky: true, run: deleteExpense, preview: previewDelete },
  // 🛠 YOUR CHANGE GOES HERE: register the new tool's function so the app can run it.
  getSummary: { risky: false, run: getSummary },
  shareSummary: { risky: true, run: shareSummary, preview: (args) => `Share this text: “${String(args.text ?? '')}”` },
};

export type Guard = {
  isEnabled: (name: string) => boolean;
  confirm: (name: string, change: string) => Promise<boolean>;
};
export type Outcome = { status: 'done' | 'error' | 'blocked' | 'declined'; result: ToolResult };

// Every call goes through here: unknown and switched-off tools are refused, risky ones wait for a
// yes, and a thrown error becomes { error } the model can read, never a crash.
export async function runTool(call: ToolCall, guard: Guard): Promise<Outcome> {
  const tool = tools[call.name];
  if (!tool) {
    return { status: 'blocked', result: { error: `There is no tool called "${call.name}". Use only the functions you were given.` } };
  }
  if (!guard.isEnabled(call.name)) {
    return { status: 'blocked', result: { error: `${call.name} is switched off by the app owner. Tell the user you can't do that right now.` } };
  }
  try {
    const change = tool.risky ? (tool.preview?.(call.args) ?? null) : null;
    if (change !== null && !(await guard.confirm(call.name, change))) {
      return { status: 'declined', result: { error: 'The user said no. Do not retry; tell the user it was cancelled.' } };
    }
    const result = await tool.run(call.args ?? {});
    return { status: 'error' in result ? 'error' : 'done', result };
  } catch (err) {
    return { status: 'error', result: { error: `The tool failed: ${err instanceof Error ? err.message : String(err)}` } };
  }
}
