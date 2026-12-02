// decide() for the offline brain: asks the model in its worker and turns its output into tool calls.
// Concept: the brain is swappable. Same Decision shape as Gemini, so the loop doesn't change.
import { getPrefs, setPrefs } from '../lib/prefs';
import { dateFromWords } from './date-words';
import { fgMessages, fgParse, fgTemplate } from './functiongemma-format';
import { offlineModel } from './models';
import { quickReply, resultReply } from './offline-replies';
import { GPU_FAILED_TEXT, markModelLoading, offlineErrorText } from './offline-status';
import { qwenMessages, qwenParse, qwenTemplate } from './qwen-format';
import { BrainError, stoppedError, type Brain, type Declaration, type Decision, type Turn } from './types';

// Each model's prompt format and output parser. keepSpecial: FunctionGemma's call markers are special tokens.
const FORMATS = {
  qwen: { messages: qwenMessages, template: qwenTemplate, parse: qwenParse, keepSpecial: false },
  functiongemma: { messages: fgMessages, template: fgTemplate, parse: fgParse, keepSpecial: true },
};

type Pending = { resolve: (value: string) => void; reject: (error: Error) => void };
let worker: Worker | null = null;
let ready = false; // the model is loaded in this tab's worker
let nextId = 1;
const pending = new Map<number, Pending>();
const progressListeners = new Set<(loaded: number, total: number) => void>();

// The worker (and Transformers.js inside it) is created only when someone uses offline mode.
function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./offline.worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', (event: MessageEvent) => {
    const { type, id, text, message, loaded, total, file } = event.data;
    if (type === 'loaded' && file) setPrefs({ offlineFile: file, offlineCrashed: false });
    if (type === 'progress') progressListeners.forEach((listener) => listener(loaded, total));
    if (type === 'gpu-failed') setPrefs({ offlineCpu: true }); // WebGPU failed twice here: use the CPU
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (type === 'error') request.reject(new Error(message));
    else request.resolve(text ?? '');
  });
  return worker;
}

// Stop ends the model's reply early in the worker, and this request stops waiting for it.
function ask(message: object, signal?: AbortSignal): Promise<string> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(stoppedError());
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ ...message, id, cpu: Boolean(getPrefs().offlineCpu), spec: offlineModel() });
    signal?.addEventListener('abort', () => {
      if (!pending.delete(id)) return;
      getWorker().postMessage({ type: 'interrupt', id });
      reject(stoppedError());
    }, { once: true });
  });
}

// Rejects when Stop is tapped: a model that is still loading carries on in the background.
const whenStopped = (signal?: AbortSignal) =>
  new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(stoppedError()), { once: true }));

// One tab at a time: two copies of the model don't fit in a phone's memory.
let releaseLock: (() => void) | null = null;
async function claimModel(): Promise<boolean> {
  if (releaseLock || !navigator.locks) return true;
  return new Promise((resolve) => {
    navigator.locks.request('hisaab-offline-model', { ifAvailable: true }, (lock) => {
      resolve(Boolean(lock));
      // Held while this tab has the model: until it's removed, or the tab closes.
      return lock ? new Promise<void>((release) => (releaseLock = release)) : undefined;
    });
  });
}

// Downloads the model the first time (with progress), or loads it from the browser cache after that.
// Only a download the user started may switch to the bigger CPU version when the GPU fails.
export async function loadOfflineModel(onProgress?: (loaded: number, total: number) => void, allowFallback = false): Promise<void> {
  if (ready) return;
  if (!(await claimModel())) throw new Error('OTHER_TAB');
  if (onProgress) progressListeners.add(onProgress);
  markModelLoading(true);
  try {
    await ask({ type: 'load', allowFallback });
    ready = true;
  } finally {
    markModelLoading(false);
    if (onProgress) progressListeners.delete(onProgress);
  }
}

// Stop this tab's copy (to switch device, or before deleting the files) and let other tabs have it.
export function stopOfflineModel() {
  worker?.terminate();
  worker = null;
  ready = false;
  pending.clear();
  releaseLock?.();
  releaseLock = null;
}

export async function removeOfflineModel(): Promise<void> {
  stopOfflineModel();
  await caches.delete('transformers-cache');
}

// Only this exchange, from the user's latest message: a small model copies old replies otherwise.
function currentExchange(contents: Turn[]): Turn[] {
  for (let i = contents.length - 1; i >= 0; i--) {
    if (contents[i].role === 'user' && contents[i].parts?.some((p) => p.text)) return contents.slice(i);
  }
  return contents;
}

const textDecision = (text: string): Decision => ({ kind: 'text', text, turn: { role: 'model', parts: [{ text }] } });

// A small model may pass the user's own words ("yesterday"); the tools want YYYY-MM-DD.
function withDates(decision: Decision): Decision {
  if (decision.kind !== 'calls') return decision;
  for (const call of decision.calls) {
    const date = call.args.date;
    if (typeof date === 'string') call.args.date = dateFromWords(date) ?? date; // unknown words: the tool explains
  }
  return decision; // the turn shares these args objects, so the trace shows the real dates too
}

async function decide(
  contents: Turn[], declarations: Declaration[], system: string, onPhase?: (text: string) => void, signal?: AbortSignal,
): Promise<Decision> {
  const last = contents[contents.length - 1];
  // After add or delete, confirm in plain words: a second pass of the model would take as long as the first.
  const quick = quickReply(last);
  if (quick) return textDecision(quick);
  try {
    if (!ready) {
      onPhase?.('Loading the offline model…');
      const progress = (loaded: number, total: number) => total && onPhase?.(`Loading the offline model… ${Math.round((loaded / total) * 100)}%`);
      await Promise.race([loadOfflineModel(progress), whenStopped(signal)]);
      onPhase?.(offlineBrain.thinking);
    }
    const format = FORMATS[offlineModel().format];
    const messages = format.messages(currentExchange(contents), system);
    const request = { type: 'generate', messages, template: format.template(declarations), keepSpecial: format.keepSpecial, maxTokens: 128 };
    const decision = withDates(format.parse(await ask(request, signal)));
    // Words after a list or a total: show the tool's real numbers rather than the model's version.
    return decision.kind === 'text' ? textDecision(resultReply(last) ?? decision.text) : decision;
  } catch (err) {
    if (err instanceof BrainError) throw err;
    if (err instanceof Error && err.message === 'GPU_FAILED') {
      ready = false;
      setPrefs({ offlineReady: false, brain: 'gemini' });
      throw new BrainError(GPU_FAILED_TEXT, 'offline');
    }
    throw new BrainError(offlineErrorText(err), 'offline');
  }
}

export const offlineBrain: Brain = { id: 'offline', thinking: 'Thinking on your device…', decide };
