// The agent loop: ask the brain to decide, run the tools it asks for, and repeat, at most 6 times.
// Concept: this is the whole "agent". The model decides; the browser acts; the results go back.
import type { Brain, Declaration, ToolCall, TraceEvent, Turn } from './types';
import { runTool, type Guard } from './tools';

export const MAX_STEPS = 6;
export const MAX_TURNS = 30;
export const STEP_LIMIT_MESSAGE = 'I stopped after too many steps. Please try a simpler request.';
export const STOPPED_MESSAGE = 'Stopped.';

export type LoopSetup = {
  brain: Brain;
  declarations: Declaration[];
  system: string;
  guard: Guard;
  onTrace: (trace: TraceEvent[]) => void; // called whenever the trace changes
  onPhase: (text: string) => void; // the loader's line: "Asking Gemini…", "Running addExpense…"
  signal?: AbortSignal; // fires when the user taps Stop
};

export type LoopResult = { reply: string; history: Turn[]; trace: TraceEvent[]; stopped?: boolean };

export async function runAgent(history: Turn[], userText: string, setup: LoopSetup): Promise<LoopResult> {
  const { brain, declarations, system, guard, onTrace, onPhase, signal } = setup;
  // 1. Add the user's message to the conversation.
  const contents: Turn[] = [...history, { role: 'user', parts: [{ text: userText }] }];
  const trace: TraceEvent[] = [];
  const update = () => onTrace([...trace]);
  const stop = () => finish(contents, trace, update, STOPPED_MESSAGE, 'Stopped by you.');

  for (let step = 1; step <= MAX_STEPS; step++) {
    // 2. Ask the current brain to decide. Stop drops whatever it was about to say.
    onPhase(brain.thinking);
    const decision = await brain.decide(contents, declarations, system, onPhase, signal).catch((err) => {
      if (signal?.aborted) return null;
      throw err;
    });
    if (!decision || signal?.aborted) return stop();
    contents.push(decision.turn); // kept exactly as the brain returned it

    // 3. Text: that's the answer. Stop.
    if (decision.kind === 'text') {
      return { reply: decision.text, history: trimHistory(contents), trace };
    }

    // 4. Tool calls: run each one in the browser, record it, and send the results back.
    // After Stop, the calls not yet run get a "stopped" result, so every call still has its answer.
    const responses = [];
    for (const call of decision.calls) {
      const response = signal?.aborted
        ? { id: call.id, name: call.name, response: { error: 'The user stopped this request.' } }
        : await runOne(call, guard, trace, update, onPhase);
      responses.push({ functionResponse: response });
    }
    contents.push({ role: 'user', parts: responses });
    if (signal?.aborted) return stop();
  }

  // 5. Too many steps: stop rather than loop forever.
  return finish(contents, trace, update, STEP_LIMIT_MESSAGE, `Stopped after ${MAX_STEPS} steps.`);
}

// Ends the turn with a short reply of our own, so the history stays a valid conversation.
function finish(contents: Turn[], trace: TraceEvent[], update: () => void, reply: string, why: string): LoopResult {
  trace.push({ kind: 'stop', message: why });
  update();
  contents.push({ role: 'model', parts: [{ text: reply }] });
  return { reply, history: trimHistory(contents), trace, stopped: reply === STOPPED_MESSAGE };
}

async function runOne(call: ToolCall, guard: Guard, trace: TraceEvent[], update: () => void, onPhase: (t: string) => void) {
  onPhase(`Running ${call.name}…`);
  const index = trace.push({ kind: 'call', name: call.name, args: call.args, status: 'running' }) - 1;
  update();
  const outcome = await runTool(call, guard);
  trace[index] = { kind: 'call', name: call.name, args: call.args, status: outcome.status, result: outcome.result };
  update();
  return { id: call.id, name: call.name, response: outcome.result };
}

// Keep the last MAX_TURNS turns for follow-ups like "delete that one". We cut only at a turn where
// the user typed text, so a tool call is never separated from its result.
export function trimHistory(contents: Turn[]): Turn[] {
  if (contents.length <= MAX_TURNS) return contents;
  for (let i = contents.length - MAX_TURNS; i < contents.length; i++) {
    const turn = contents[i];
    if (turn.role === 'user' && turn.parts?.some((p) => p.text !== undefined)) return contents.slice(i);
  }
  return contents.slice(-2);
}
