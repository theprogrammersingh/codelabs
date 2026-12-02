// Qwen3's chat format: Gemini-shaped turns in, <tool_call> blocks out.
// Concept: the brain is swappable. Each model speaks its own format; the loop never sees it.
import { OFFLINE_FAILED } from './offline-status';
import { BrainError, type Declaration, type Decision, type ToolCall, type Turn } from './types';

export const qwenTemplate = (declarations: Declaration[]) => ({
  enable_thinking: false,
  tools: declarations.map((d) => ({
    type: 'function',
    function: { name: d.name, description: d.description, parameters: d.parametersJsonSchema },
  })),
});

// Gemini-shaped turns → the chat messages Qwen's template expects.
export function qwenMessages(contents: Turn[], system: string) {
  const messages: Record<string, unknown>[] = [{ role: 'system', content: system }];
  for (const turn of contents) {
    const parts = (turn.parts ?? []).filter((p) => !p.thought);
    const text = parts.map((p) => p.text ?? '').join('');
    const calls = parts.filter((p) => p.functionCall).map((p) => ({ type: 'function', function: { name: p.functionCall?.name, arguments: p.functionCall?.args ?? {} } }));
    const results = parts.filter((p) => p.functionResponse);
    if (results.length) {
      results.forEach((p) => messages.push({ role: 'tool', content: JSON.stringify(p.functionResponse?.response ?? {}) }));
    } else if (turn.role === 'model') {
      messages.push({ role: 'assistant', content: text, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      messages.push({ role: 'user', content: text });
    }
  }
  return messages;
}

function toCall(json: string): ToolCall | null {
  try {
    const parsed = JSON.parse(json);
    const args = typeof parsed.arguments === 'string' ? JSON.parse(parsed.arguments) : parsed.arguments;
    return typeof parsed.name === 'string' ? { name: parsed.name, args: args ?? {} } : null;
  } catch {
    return null; // not valid JSON: skip it
  }
}

// Qwen writes calls as <tool_call>{"name": ..., "arguments": {...}}</tool_call>, and sometimes forgets the tags.
export function qwenParse(raw: string): Decision {
  const clean = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  const blocks = [...clean.matchAll(/<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g)].map((m) => m[1]);
  const bare = !blocks.length && clean.startsWith('{') ? [clean] : [];
  const calls = [...blocks, ...bare].map(toCall).filter((c): c is ToolCall => c !== null);
  if (calls.length) {
    return { kind: 'calls', calls, turn: { role: 'model', parts: calls.map((c) => ({ functionCall: { name: c.name, args: c.args } })) } };
  }
  // Empty, a broken call, or made-up data written as JSON: none of it is a real answer.
  if (!clean || clean.includes('<tool_call>') || clean.startsWith('{')) throw new BrainError(OFFLINE_FAILED, 'offline');
  return { kind: 'text', text: clean, turn: { role: 'model', parts: [{ text: clean }] } };
}
