// The shapes everything agrees on: an expense, a tool, a turn, the brain's decision and a trace line.
// Concept: both brains return the same Decision, so one loop can serve Gemini and the offline model.

export const CATEGORIES = ['food', 'travel', 'bills', 'shopping', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export type Expense = {
  id: string;
  amount: number;
  category: Category;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
};

export type Args = Record<string, unknown>;
export type ToolResult = Record<string, unknown>;

// What the model sees for one tool (Gemini's FunctionDeclaration, with a plain JSON Schema).
export type Declaration = {
  name: string;
  description: string;
  parametersJsonSchema: Record<string, unknown>;
};

// What the app runs for one tool.
export type Tool = {
  risky: boolean; // risky tools wait for the user to say yes
  run: (args: Args) => ToolResult | Promise<ToolResult>;
  preview?: (args: Args) => string | null; // the exact change, shown in the confirmation sheet
};

// One message in the conversation, in Gemini's format (the offline brain converts it).
export type Part = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { id?: string; name?: string; args?: Args };
  functionResponse?: { id?: string; name?: string; response?: ToolResult };
};
export type Turn = { role?: string; parts?: Part[] };

export type ToolCall = { id?: string; name: string; args: Args };

// What a brain decides: answer with text, or ask the app to run tools.
export type Decision =
  | { kind: 'text'; text: string; turn: Turn }
  | { kind: 'calls'; calls: ToolCall[]; turn: Turn };

export type Brain = {
  id: 'gemini' | 'offline';
  thinking: string; // the loader line while this brain decides
  // onPhase lets a brain update the loader line, e.g. while the offline model loads. signal fires on Stop.
  decide: (
    contents: Turn[], declarations: Declaration[], system: string, onPhase?: (text: string) => void, signal?: AbortSignal,
  ) => Promise<Decision>;
};

export type CallStatus = 'running' | 'done' | 'error' | 'blocked' | 'declined';
export type TraceEvent =
  | { kind: 'call'; name: string; args: Args; status: CallStatus; result?: ToolResult }
  | { kind: 'stop'; message: string };

// A brain error the chat can show as a friendly message.
export class BrainError extends Error {
  kind: 'key' | 'network' | 'model' | 'rate' | 'offline' | 'stopped' | 'other';
  constructor(message: string, kind: BrainError['kind'] = 'other') {
    super(message);
    this.kind = kind;
  }
}

// What a brain throws when the user taps Stop while it is thinking.
export const stoppedError = () => new BrainError('Stopped.', 'stopped');
