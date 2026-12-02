// A Web Worker that runs the offline model with Transformers.js, so the page never freezes while it thinks.
// Concept: on-device AI. The same tools and prompt, decided by a small model with no internet.
import { AutoModelForCausalLM, AutoTokenizer, InterruptableStoppingCriteria } from '@huggingface/transformers';
import { cacheKey, type Device, type OfflineModelSpec } from './models';
import { progressReporter, pruneModelFiles } from './offline-cache';

type Message = Record<string, unknown>;
type Loaded = { tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>; model: Awaited<ReturnType<typeof AutoModelForCausalLM.from_pretrained>> };
type LoadOptions = { cpu: boolean; allowFallback: boolean; spec: OfflineModelSpec };
type Generate = { messages: Message[]; template: object; keepSpecial: boolean; maxTokens: number };

const post = (message: object) => self.postMessage(message);
let loading: Promise<Loaded> | null = null;
let device: Device = 'wasm';
let stopper: InterruptableStoppingCriteria | null = null; // the reply being written, so Stop can end it

// The error text the page looks for (offline-brain.ts): WebGPU can't run the model on this device.
const GPU_FAILED = 'GPU_FAILED';
const isGpuError = (err: unknown) =>
  /webgpu|wgpu|vk_error|vulkan|d3d12|dawn|compute ?pipeline|ortrun|device (was )?lost/i.test(err instanceof Error ? err.message : String(err));

// WebGPU is much faster; WASM works everywhere else, and where WebGPU keeps failing.
async function pickDevice(cpu: boolean): Promise<Device> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (cpu || !gpu) return 'wasm';
  try {
    return (await gpu.requestAdapter()) ? 'webgpu' : 'wasm';
  } catch {
    return 'wasm';
  }
}

async function loadOn(spec: OfflineModelSpec, target: Device): Promise<Loaded> {
  const progress_callback = progressReporter(post);
  // Transformers.js keeps the files in the browser cache, so the second load works offline.
  const tokenizer = await AutoTokenizer.from_pretrained(spec.id, { revision: spec.revision, progress_callback });
  const model = await AutoModelForCausalLM.from_pretrained(spec.id, {
    revision: spec.revision,
    dtype: spec.dtype[target] as never,
    device: target,
    progress_callback,
    // On the CPU, trade a little speed for a lower memory peak: phones run out of memory first.
    ...(target === 'wasm' ? { session_options: { enableCpuMemArena: false, enableMemPattern: false } } : {}),
  });
  return { tokenizer, model };
}

// A short test run. Some graphics drivers report WebGPU but can't build the model's GPU programs;
// this finds out while setting up instead of in the middle of a chat.
async function warmUp({ tokenizer, model }: Loaded) {
  const inputs = tokenizer('Hi', { return_tensor: true }) as object;
  await model.generate({ ...inputs, max_new_tokens: 2, do_sample: false } as never);
}

// Try the GPU twice: the first failure is sometimes passing (memory pressure from another app or tab).
async function loadOnGpu(spec: OfflineModelSpec): Promise<Loaded> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let loaded: Loaded | null = null;
    try {
      loaded = await loadOn(spec, 'webgpu');
      await warmUp(loaded);
      return loaded;
    } catch (err) {
      if (!loaded && !isGpuError(err)) throw err; // a failed download is just a failed download
      await loaded?.model.dispose().catch(() => undefined);
      lastError = err;
    }
  }
  throw Object.assign(new Error(GPU_FAILED), { cause: lastError });
}

async function loadModel({ cpu, allowFallback, spec }: LoadOptions): Promise<Loaded> {
  device = await pickDevice(cpu);
  try {
    const loaded = device === 'webgpu' ? await loadOnGpu(spec) : await loadOn(spec, 'wasm');
    await pruneModelFiles(spec, cacheKey(spec, device)).catch(() => undefined); // older files can go
    return loaded;
  } catch (err) {
    if (!(err instanceof Error) || err.message !== GPU_FAILED) throw err;
    device = 'wasm';
    post({ type: 'gpu-failed' });
    // Setting up: carry on with the CPU version. Mid-chat: don't start a big download unasked.
    if (!allowFallback) throw err;
    const loaded = await loadOn(spec, 'wasm');
    await pruneModelFiles(spec, cacheKey(spec, 'wasm')).catch(() => undefined);
    return loaded;
  }
}

function load(options: LoadOptions): Promise<Loaded> {
  if (!loading) {
    loading = loadModel(options);
    loading.catch(() => (loading = null)); // let the user try again after a failed download
  }
  return loading;
}

async function generate(request: Generate, loadOptions: LoadOptions): Promise<string> {
  const loaded = await load(loadOptions);
  const { tokenizer, model } = loaded;
  // The chat template writes the tools into the prompt in the format this model was trained on.
  const options = { add_generation_prompt: true, return_dict: true, ...request.template };
  const inputs = tokenizer.apply_chat_template(request.messages as never, options as never) as unknown as { input_ids: { dims: number[] } };
  let output: { slice: (...ranges: unknown[]) => unknown };
  try {
    stopper = new InterruptableStoppingCriteria();
    const options = { ...inputs, max_new_tokens: request.maxTokens, do_sample: false, stopping_criteria: stopper };
    output = (await model.generate(options as never)) as never;
  } catch (err) {
    if (device !== 'webgpu' || !isGpuError(err)) throw err;
    loading = null; // the GPU failed on a longer prompt than the test run: free it, reload next time
    await loaded.model.dispose().catch(() => undefined);
    post({ type: 'gpu-failed' });
    throw new Error(GPU_FAILED);
  } finally {
    stopper = null;
  }
  const newTokens = output.slice(null, [inputs.input_ids.dims[1], null]);
  return tokenizer.batch_decode(newTokens as never, { skip_special_tokens: !request.keepSpecial })[0] ?? '';
}

self.addEventListener('message', async (event: MessageEvent) => {
  const { type, id, cpu = false, allowFallback = false, spec, ...request } = event.data;
  if (type === 'interrupt') return stopper?.interrupt(); // the page has stopped waiting; end the reply now
  try {
    if (type === 'load') {
      await load({ cpu, allowFallback, spec });
      post({ type: 'loaded', id, device, file: cacheKey(spec, device) });
    } else if (type === 'generate') {
      post({ type: 'result', id, text: await generate(request as Generate, { cpu, allowFallback: false, spec }) });
    }
  } catch (err) {
    post({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
  }
});
