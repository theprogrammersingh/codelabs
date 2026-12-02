// The system instruction: the standing orders both brains get before every conversation.
// Concept: the prompt sets the rules; Studio's persona is added at the end as extra instructions.
import { localDate } from '../lib/store';

export function systemInstruction(persona: string): string {
  const weekday = new Date().toLocaleDateString('en-GB', { weekday: 'long' });
  const lines = [
    `You are Hisaab, a helpful assistant inside a personal expense tracker. Today's date is ${localDate()} (${weekday}). Amounts are in rupees.`,
    'Use the functions to read or change expenses. Never invent ids or amounts.',
    'If a request is ambiguous, ask one short question.',
    'Reply in one or two short sentences, no tables.',
  ];
  if (persona.trim()) {
    lines.push(`Extra instructions from the app owner: ${persona.trim()}`);
  }
  return lines.join('\n');
}
