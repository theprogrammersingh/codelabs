// FunctionGemma's chat format: Gemini-shaped turns in, <start_function_call> blocks out.
// Concept: the brain is swappable. Each model speaks its own format; the loop never sees it.
import { OFFLINE_FAILED } from './offline-status';
import { BrainError, type Args, type Declaration, type Decision, type ToolCall, type Turn } from './types';

export const fgTemplate = (declarations: Declaration[]) => ({
  tools: declarations.map((d) => ({
    type: 'function',
    function: { name: d.name, description: d.description, parameters: d.parametersJsonSchema },
  })),
});

// Gemini-shaped turns → the messages FunctionGemma's template expects. The system prompt becomes its
// "developer" turn, and tool results go back as { name, response } pairs.
export function fgMessages(contents: Turn[], system: string) {
  const messages: Record<string, unknown>[] = [{ role: 'system', content: system }];
  for (const turn of contents) {
    const parts = (turn.parts ?? []).filter((p) => !p.thought);
    const results = parts.flatMap((p) => (p.functionResponse ? [{ name: p.functionResponse.name, response: p.functionResponse.response ?? {} }] : []));
    const calls = parts.flatMap((p) => (p.functionCall ? [{ type: 'function', function: { name: p.functionCall.name, arguments: p.functionCall.args ?? {} } }] : []));
    const text = parts.map((p) => p.text ?? '').join('');
    if (results.length) messages.push({ role: 'tool', content: results });
    else if (calls.length) messages.push({ role: 'assistant', tool_calls: calls });
    else messages.push({ role: turn.role === 'model' ? 'assistant' : 'user', content: text });
  }
  return messages;
}

// key:<escape>text<escape> is a string; anything else is a number, true/false, or left as text.
function readArgs(body: string): Args {
  const args: Args = {};
  for (const [, key, quoted, raw] of body.matchAll(/(\w+):(?:<escape>([\s\S]*?)<escape>|([^,}]*))/g)) {
    if (quoted !== undefined) args[key] = quoted;
    else if (raw === 'true' || raw === 'false') args[key] = raw === 'true';
    else args[key] = raw.trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw.trim();
  }
  return args;
}

const SPECIAL = /<(end_of_turn|start_function_response|end_function_response|eos|pad)>/g;

// FunctionGemma writes calls as <start_function_call>call:name{key:<escape>value<escape>}<end_function_call>.
export function fgParse(raw: string): Decision {
  const calls: ToolCall[] = [];
  for (const [, name, body] of raw.matchAll(/<start_function_call>call:(\w+)\{([\s\S]*?)\}<end_function_call>/g)) {
    calls.push({ name, args: readArgs(body) });
  }
  if (calls.length) {
    return { kind: 'calls', calls, turn: { role: 'model', parts: calls.map((c) => ({ functionCall: { name: c.name, args: c.args } })) } };
  }
  const text = raw.replace(SPECIAL, '').trim();
  // Empty, or a call that was cut off: neither is a real answer.
  if (!text || text.includes('<start_function_call>')) throw new BrainError(OFFLINE_FAILED, 'offline');
  return { kind: 'text', text, turn: { role: 'model', parts: [{ text }] } };
}
