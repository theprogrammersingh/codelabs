// Offline model health: readable error messages, the downloaded-files check, and crash detection.
// Concept: on-device AI fails in device-shaped ways (memory, drivers). Say what happened and what to do.
import { getPrefs, setPrefs } from '../lib/prefs';
import { cacheKey, offlineModel } from './models';

export const OFFLINE_FAILED = "The offline model couldn't work that out. Try a simpler request or switch to Gemini.";
export const GPU_FAILED_TEXT =
  "Your device's graphics chip couldn't run the offline model, so Hisaab will use the processor instead. " +
  'Download the processor version in Settings (it runs slower, but works), or switch to Gemini.';
export const OTHER_TAB_TEXT =
  'The offline model is already open in another Hisaab tab. Close that tab first: two copies at once don\'t fit in a phone\'s memory.';

const MEMORY = /bad_alloc|out of memory|memory access out of bounds|allocation failed|could not allocate|aborted\(/i;
const NETWORK = /failed to fetch|networkerror|network error|load failed|err_internet|offline/i;

// Turns runtime errors into advice people can act on. "std::bad_alloc" means memory, not the network.
export function offlineErrorText(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (text === 'OTHER_TAB') return OTHER_TAB_TEXT;
  if (MEMORY.test(text)) {
    return "This device ran out of memory loading the offline model. Close other apps and browser tabs, then try again. If it still fails, this device can't run it: use Gemini instead.";
  }
  if (NETWORK.test(text)) return 'The download stopped. Check your connection and try again; finished parts are kept.';
  return `The offline model failed to load: ${text}`;
}

// Phones close a tab that runs out of memory and reload it (iPhone Safari does this at 100%).
// A flag in sessionStorage survives that reload but not closing the tab, so it can tell the two apart.
const LOADING = 'hisaab.modelLoading';

export function markModelLoading(on: boolean) {
  try {
    if (on) sessionStorage.setItem(LOADING, '1');
    else sessionStorage.removeItem(LOADING);
  } catch {
    // Storage blocked: crash detection is a nicety, not a requirement.
  }
}

export function detectModelCrash() {
  try {
    if (sessionStorage.getItem(LOADING) !== '1') return;
    sessionStorage.removeItem(LOADING);
  } catch {
    return;
  }
  const { brain } = getPrefs();
  setPrefs({ offlineCrashed: true, brain: brain === 'offline' ? 'gemini' : brain });
}

// The model files can change (a newer app version, or the GPU-to-CPU switch). If the file this device
// needs isn't cached, ask for a download in Settings rather than starting one mid-chat.
export async function checkOfflineFiles(): Promise<void> {
  const { offlineReady, offlineCpu, brain } = getPrefs();
  if (!offlineReady || !('caches' in window)) return;
  const spec = offlineModel();
  const wanted = offlineCpu ? [cacheKey(spec, 'wasm')] : [cacheKey(spec, 'webgpu'), cacheKey(spec, 'wasm')];
  const urls = (await (await caches.open('transformers-cache')).keys()).map((request) => request.url);
  const found = wanted.find((key) => urls.some((url) => url.includes(key)));
  if (found) setPrefs({ offlineFile: found });
  else setPrefs({ offlineReady: false, brain: brain === 'offline' ? 'gemini' : brain });
}
