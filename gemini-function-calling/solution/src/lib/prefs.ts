// Which brain answers, which Gemini model it uses, and whether setup and the offline download are done.
// Concept: the brain switch. Same tools and loop; only the "decide" step changes.
import { persisted } from './persisted';
import { DEFAULT_MODEL } from '../agent/models';

export type BrainId = 'gemini' | 'offline';

export type Prefs = {
  brain: BrainId;
  model: string; // a model id checked against the key's model list in setup
  offlineReady: boolean; // the offline model has been downloaded to this browser
  offlineFile?: string; // the model file that loaded last time, e.g. model_quantized.onnx
  offlineCrashed?: boolean; // the page closed while the model was loading (usually out of memory)
  offlineCpu?: boolean; // WebGPU failed on this device, so the offline model runs on the CPU (WebAssembly)
  setupDone: boolean; // the user finished the setup screen (a key and model, or the offline model)
};

const prefs = persisted<Prefs>('hisaab.prefs', () => ({
  brain: 'gemini',
  model: DEFAULT_MODEL,
  offlineReady: false,
  setupDone: false,
}));

export const usePrefs = prefs.use;

export function getPrefs(): Prefs {
  const current = prefs.get();
  return current.model ? current : { ...current, model: DEFAULT_MODEL };
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs.set({ ...prefs.get(), ...patch });
}
