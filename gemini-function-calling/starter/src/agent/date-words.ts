// Turns the date words a small model copies from the user ("yesterday", "last friday", "28 nov") into YYYY-MM-DD.
// Concept: split the work. The model picks out the words; plain code does the date maths it would get wrong.
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Romanised Nepali: aja = today, hijo = yesterday, asti = the day before yesterday.
const DAYS_BACK: Record<string, number> = { today: 0, aja: 0, aaja: 0, yesterday: 1, hijo: 1, 'day before yesterday': 2, asti: 2 };

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function daysBefore(now: Date, days: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() - days);
  return iso(d);
}

// "28 nov", "nov 28", "5th december": the most recent such day, so it's never in the future.
function dayOfMonth(words: string, now: Date): string | null {
  const match = words.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]+)$/) ?? words.match(/^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?$/);
  if (!match) return null;
  const [day, name] = /^\d/.test(match[1]) ? [Number(match[1]), match[2]] : [Number(match[2]), match[1]];
  const month = MONTHS.indexOf(name.slice(0, 3));
  if (month < 0 || day < 1 || day > 31) return null;
  const date = new Date(now.getFullYear(), month, day);
  if (date.getMonth() !== month) return null; // e.g. 31 feb
  if (date > now) date.setFullYear(date.getFullYear() - 1);
  return iso(date);
}

// Returns YYYY-MM-DD, or null when the words aren't a date this understands.
export function dateFromWords(text: string, now = new Date()): string | null {
  const words = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^on /, '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(words)) return words;
  if (words in DAYS_BACK) return daysBefore(now, DAYS_BACK[words]);
  const ago = words.match(/^(\d{1,3}) days? ago$/);
  if (ago) return daysBefore(now, Number(ago[1]));
  const weekday = WEEKDAYS.indexOf(words.replace(/^last /, ''));
  // A weekday means the most recent one before today: "monday" on a Monday is a week ago.
  if (weekday >= 0) return daysBefore(now, (now.getDay() - weekday + 7) % 7 || 7);
  return dayOfMonth(words, now);
}
