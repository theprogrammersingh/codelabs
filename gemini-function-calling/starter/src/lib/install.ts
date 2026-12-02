// Install state: holds the browser's install offer, knows if Hisaab is installed, and remembers "Not now".
// Concept: a PWA can be installed like an app. We ask at a good moment, once, and never nag.
import { useSyncExternalStore } from 'react';
import { persisted } from './persisted';
import { browserName, installMethod, isStandalone, type InstallMethod } from './platform';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type Win = Window & { __installPrompt?: InstallPromptEvent };

export type InstallState = { method: InstallMethod; browser: string };

const NOT_NOW_DAYS = 14;
const memory = persisted('hisaab.install', () => ({ visits: 0, dismissedAt: 0 }));

// app/index.html catches the offer before this file loads; later offers arrive here.
let offer: InstallPromptEvent | null = (window as Win).__installPrompt ?? null;
let installed = isStandalone();
let state: InstallState = compute();
const listeners = new Set<() => void>();

function compute(): InstallState {
  return { method: installed ? 'installed' : installMethod(Boolean(offer)), browser: browserName() };
}

function refresh() {
  state = compute();
  listeners.forEach((listener) => listener());
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // we show our own Install button instead of the browser's mini bar
  offer = event as InstallPromptEvent;
  refresh();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  offer = null;
  refresh();
});
matchMedia('(display-mode: standalone)').addEventListener?.('change', () => {
  installed = isStandalone();
  refresh();
});

export function useInstall(): InstallState {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state);
}

// Opens the browser's own install dialog. Each offer can be used once.
export async function promptInstall(): Promise<boolean> {
  if (!offer) return false;
  const current = offer;
  offer = null;
  await current.prompt();
  const { outcome } = await current.userChoice;
  refresh();
  return outcome === 'accepted';
}

// Counted once per app launch: the banner waits for a second visit (or a first expense).
export function countVisit() {
  const current = memory.get();
  memory.set({ ...current, visits: current.visits + 1 });
}

// The banner shows from the second visit, or once the app has proved useful (an expense was added),
// and stays away for two weeks after "Not now". Settings always has the Install button.
export function useInstallBannerAllowed(engaged: boolean): boolean {
  const { visits, dismissedAt } = memory.use();
  return (visits >= 2 || engaged) && Date.now() - dismissedAt > NOT_NOW_DAYS * 86_400_000;
}

export function dismissInstall() {
  memory.set({ ...memory.get(), dismissedAt: Date.now() });
}
