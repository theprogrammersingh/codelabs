// Saves, reads and forgets the user's own Gemini API key, in this browser only.
// Concept: bring your own key. The key is sent to Google's Gemini API and nowhere else.
import { persisted } from './persisted';

// There is no default key in the code, ever. Each person pastes their own.
const key = persisted<string>('hisaab.geminiKey', () => '');

export const useKey = key.use;
export const getKey = key.get;

export function saveKey(value: string) {
  key.set(cleanKey(value));
}

// Tidy what people often paste along with the key: spaces, quotes, or a whole `GEMINI_API_KEY=...` line.
export function cleanKey(value: string): string {
  return value
    .trim()
    .replace(/^(export\s+)?[A-Z_]*KEY\s*[=:]\s*/i, '')
    .replace(/^["'`]+|["'`;,]+$/g, '')
    .trim();
}

export function forgetKey() {
  key.set('');
}

// Show only the last 4 characters, so the key never appears on screen in full.
export function maskKey(value: string): string {
  return value ? `•••• ${value.slice(-4)}` : '';
}

// A light check that catches obvious paste mistakes (a sentence, a half-copied key). Key formats change,
// for example newer keys can start with "AQ." and contain dots, so Google does the real check.
export function looksLikeKey(value: string): boolean {
  return /^[\x21-\x7E]{20,}$/.test(cleanKey(value));
}

export const AI_STUDIO_URL = 'https://aistudio.google.com/apikey';
