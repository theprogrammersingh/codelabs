// Keeps Hisaab current: registers the service worker, checks for a new version, and switches on request.
// Concept: a PWA updates itself. The new version downloads in the background; the user picks when to switch.
import { useSyncExternalStore } from 'react';

export type UpdateStatus = 'current' | 'checking' | 'downloading' | 'ready' | 'updating';
export type UpdateState = { status: UpdateStatus; justUpdated: boolean; lastChecked: number };

const BASE = import.meta.env.BASE_URL;
const CHECK_EVERY = 30 * 60_000; // while the app is open
const MIN_GAP = 60_000; // don't ask again within a minute
const JUST_UPDATED = 'hisaab.justUpdated';

let registration: ServiceWorkerRegistration | null = null;
let waiting: ServiceWorker | null = null; // the downloaded version, waiting for "Update"
let state: UpdateState = { status: 'current', justUpdated: sessionStorage.getItem(JUST_UPDATED) === '1', lastChecked: 0 };
sessionStorage.removeItem(JUST_UPDATED);
const listeners = new Set<() => void>();

function set(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function useUpdate(): UpdateState {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state);
}

function markReady(worker: ServiceWorker | null) {
  waiting = worker;
  set({ status: 'ready' });
}

// A worker that finishes installing while this page already has one is an update, not the first install.
function watch(worker: ServiceWorker | null) {
  if (!worker) return;
  if (navigator.serviceWorker.controller) set({ status: 'downloading' });
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) markReady(worker);
    else if (worker.state === 'installed' || worker.state === 'redundant') set({ status: 'current' });
  });
}

async function register() {
  try {
    // 'none': always fetch sw.js itself fresh, so a new version is seen straight away.
    registration = await navigator.serviceWorker.register(`${BASE}sw.js`, { updateViaCache: 'none' });
  } catch {
    return; // no service worker (private window, some in-app browsers): version.json does the checking
  }
  if (registration.waiting && navigator.serviceWorker.controller) markReady(registration.waiting);
  else watch(registration.installing);
  registration.addEventListener('updatefound', () => watch(registration!.installing));
}

// Browsers without a service worker: compare our build with the one on the server.
async function checkVersionFile() {
  const response = await fetch(`${BASE}version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) return;
  const { build } = await response.json();
  if (build && build !== __BUILD_ID__) markReady(null);
}

export async function checkForUpdate(force = false) {
  const busy = state.status === 'ready' || state.status === 'updating' || state.status === 'downloading';
  if (!import.meta.env.PROD || busy || !navigator.onLine) return;
  if (!force && Date.now() - state.lastChecked < MIN_GAP) return;
  set({ status: 'checking', lastChecked: Date.now() });
  try {
    if (registration) await registration.update();
    else await checkVersionFile();
  } catch {
    // Offline or the server didn't answer: try again next time.
  }
  if (state.status === 'checking') set({ status: registration?.installing ? 'downloading' : 'current' });
}

// Switch to the new version: tell it to take over, then reload once it has.
export function applyUpdate() {
  set({ status: 'updating' });
  sessionStorage.setItem(JUST_UPDATED, '1');
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  };
  if (!waiting) return reload();
  navigator.serviceWorker.addEventListener('controllerchange', reload);
  waiting.postMessage({ type: 'SKIP_WAITING' });
  setTimeout(reload, 4000); // a slow handover shouldn't leave the button spinning
}

// Check when the app comes back to the screen (installed apps are resumed, not reloaded),
// when the connection returns, and every half hour while it's open.
export function startUpdates() {
  if (!import.meta.env.PROD) return;
  if ('serviceWorker' in navigator) window.addEventListener('load', register);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
  window.addEventListener('online', () => checkForUpdate());
  setInterval(() => document.visibilityState === 'visible' && checkForUpdate(), CHECK_EVERY);
}

// The build id is a base-36 timestamp: show it as a date people can read.
export function versionLabel(): string {
  const time = parseInt(__BUILD_ID__, 36);
  if (!import.meta.env.PROD || !time) return 'Development build';
  return new Date(time).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
