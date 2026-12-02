// What the model sees: each tool's name, description and parameters, as JSON Schema.
// Concept: function declarations. The model reads only these to decide which function to call.
import { CATEGORIES, type Declaration } from './types';
import type { StudioSettings } from '../lib/studio';

const addExpense: Declaration = {
  name: 'addExpense',
  description:
    'Save one new expense when the user says they paid, spent or bought something. ' +
    'If the amount is missing or unclear, ask the user instead of guessing. ' +
    'Do not use this to change or remove an expense.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      amount: { type: 'number', description: 'Amount in rupees. More than 0, at most 1,000,000.' },
      category: { type: 'string', enum: [...CATEGORIES], description: 'The closest category. Use "other" if none fits.' },
      note: { type: 'string', description: 'A short label such as "Momo" or "Bus to Patan". At most 60 characters.' },
      date: { type: 'string', description: 'YYYY-MM-DD. Work out words like "yesterday" from today\'s date. Leave out for today.' },
    },
    required: ['amount', 'category', 'note'],
  },
};

const listExpenses: Declaration = {
  name: 'listExpenses',
  description:
    'List saved expenses with their ids, newest first (at most 30). ' +
    'Use it to answer questions about particular expenses, or to find the id of an expense before deleting it. ' +
    'Never guess an id: look it up here.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      category: { type: 'string', enum: [...CATEGORIES], description: 'Only list this category. Leave out for all.' },
    },
  },
};

const deleteExpense: Declaration = {
  name: 'deleteExpense',
  description:
    'Delete one expense by its id. Only use an id you got from listExpenses in this conversation; never invent one. ' +
    'If several expenses match, ask the user which one. The app asks the user to confirm. If they say no, do not try again.',
  parametersJsonSchema: {
    type: 'object',
    properties: { id: { type: 'string', description: 'The id from listExpenses.' } },
    required: ['id'],
  },
};

const getSummary: Declaration = {
  name: 'getSummary',
  description:
    'Get the total spent, the number of expenses and the total for each category, worked out by the app. ' +
    'Use it for any question about how much was spent, overall or in one category. ' +
    'Never add up amounts yourself. Pass a date for one day only; leave it out for everything.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      date: { type: 'string', description: 'YYYY-MM-DD to summarise one day. Leave out for all expenses.' },
    },
  },
};

const shareSummary: Declaration = {
  name: 'shareSummary',
  description:
    "Open the phone's share sheet with a short text, so the user can send it to a friend or another app. " +
    'Only use it when the user asks to share or send something. The app asks the user to confirm first.',
  parametersJsonSchema: {
    type: 'object',
    properties: { text: { type: 'string', description: 'The text to share. At most 300 characters.' } },
    required: ['text'],
  },
};

export const declarations: Declaration[] = [
  addExpense,
  listExpenses,
  deleteExpense,
  // 🛠 YOUR CHANGE GOES HERE: declare a new tool above, then add it to this list.
  getSummary,
  shareSummary,
];

// What the model actually gets: tools switched off in Studio are left out,
// and an edited description replaces the default one.
export function activeDeclarations(studio: StudioSettings): Declaration[] {
  return declarations
    .filter((d) => studio.tools[d.name]?.enabled !== false)
    .map((d) => ({ ...d, description: studio.tools[d.name]?.description?.trim() || d.description }));
}
