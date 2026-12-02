// decide() for the online brain: sends the conversation straight to Gemini with the user's own key.
// Concept: function calling. Gemini replies with text, or with calls for the app to run.
import { BrainError, stoppedError, type Brain, type Declaration, type Decision, type ToolCall, type Turn } from './types';
import { getKey } from '../lib/key';
import { getPrefs } from '../lib/prefs';

type Client = { models: { generateContent: (request: object) => Promise<{ candidates?: { content?: Turn }[] }> } };
let cached: { key: string; client: Client } | null = null;

// The SDK is loaded only when the first message is sent, so it stays out of the first page load.
async function getClient(key: string): Promise<Client> {
  if (cached?.key === key) return cached.client;
  const { GoogleGenAI } = await import('@google/genai');
  const client = new GoogleGenAI({ apiKey: key }) as unknown as Client;
  cached = { key, client };
  return client;
}

async function decide(contents: Turn[], declarations: Declaration[], system: string, _onPhase?: unknown, signal?: AbortSignal): Promise<Decision> {
  const key = getKey();
  if (!key) throw new BrainError('Add your free Gemini API key in Settings to start chatting.', 'key');
  if (!navigator.onLine) throw new BrainError("You're offline, so Gemini can't be reached. Switch to the On-device brain in Settings.", 'network');

  const client = await getClient(key);
  let response;
  try {
    response = await client.models.generateContent({
      model: getPrefs().model,
      contents,
      config: {
        systemInstruction: system,
        tools: declarations.length ? [{ functionDeclarations: declarations }] : undefined,
        abortSignal: signal, // Stop cancels the request in the browser
      },
    });
  } catch (err) {
    throw signal?.aborted ? stoppedError() : friendlyError(err);
  }

  // We keep Gemini's turn unchanged, so its thought signatures go back with the next request.
  const turn: Turn = response.candidates?.[0]?.content ?? { role: 'model', parts: [] };
  const parts = turn.parts ?? [];
  const calls: ToolCall[] = parts
    .filter((p) => p.functionCall?.name)
    .map((p) => ({ id: p.functionCall?.id, name: p.functionCall?.name ?? '', args: p.functionCall?.args ?? {} }));
  if (calls.length) return { kind: 'calls', calls, turn };

  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('').trim();
  if (!text) {
    const fallback = "I couldn't come up with an answer. Please try again.";
    return { kind: 'text', text: fallback, turn: { role: 'model', parts: [{ text: fallback }] } };
  }
  return { kind: 'text', text, turn: { ...turn, role: 'model' } };
}

// Turn API errors into messages a person can act on. The key is never included.
function friendlyError(err: unknown): BrainError {
  const status = typeof err === 'object' && err && 'status' in err ? Number((err as { status: unknown }).status) : 0;
  const message = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403 || /api[_ ]?key/i.test(message)) {
    return new BrainError("Gemini didn't accept your API key. Check it in Settings, or get a free one from AI Studio.", 'key');
  }
  if (status === 404) return new BrainError("That Gemini model isn't available for your key. Pick another model in Settings.", 'model');
  if (status === 429) return new BrainError("You've reached your free Gemini limit for now. Wait a minute and try again.", 'rate');
  if (status >= 500) return new BrainError('Gemini is busy right now. Try again in a moment.', 'other');
  if (!status) return new BrainError("Couldn't reach Gemini. Check your connection, or switch to the On-device brain in Settings.", 'network');
  return new BrainError(`Gemini couldn't answer that (${status}). Try again, or rephrase your message.`, 'other');
}

export const geminiBrain: Brain = { id: 'gemini', thinking: 'Asking Gemini…', decide };
