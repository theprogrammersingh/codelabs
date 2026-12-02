author: Simar Preet Singh
summary: Use function calling in the Gemini API to build an AI agent that adds, finds and deletes expenses by calling your web app's own functions, then give it a new tool.
id: gemini-function-calling
categories: web,ai
environments: Web
status: Draft
feedback link: https://github.com/theprogrammersingh/codelabs/issues
analytics account:

# Build an AI agent with Gemini API function calling

## Overview
Duration: 0:02:00

A chatbot can only talk. Hisaab (हिसाब, "keeping account" in Nepali and Hindi) is a small expense tracker whose agent does things: you type "I paid 120 for a bus yesterday" and an expense appears. The model never touches the app. Hisaab sends your message and a list of function declarations to the Gemini API with `generateContent`. Gemini replies with a `functionCall`, which is just the name of a function and its arguments, and the app decides whether to run it. That's function calling, also called tool calling.

### What you'll build

You'll run Hisaab on your phone, watch every call the agent makes, change how it behaves without code, and then give it a new tool, `getSummary`, so it can answer "How much did I spend on food?" with numbers your code worked out instead of numbers the model guessed.

### What you'll learn

- What Gemini sees (function declarations) and what your app runs (tools)
- How the agent loop works: call the Gemini API, run the function it asks for, send the result back, repeat
- Why every argument the model sends gets validated, and why risky tools wait for a yes
- How the same tools run offline with a small on-device model

### What you need

- A free Gemini API key from Google AI Studio. Google only issues keys to people aged 18 or older. If you can't get one, pair up with someone who has a key and work on one phone.
- A phone with an up-to-date Chrome or Safari
- For the coding steps: Node.js 20.19 or later (22 LTS is fine), `git` and a code editor
- Basic TypeScript and React. You'll paste most of the code, but you should be able to read it.
- Optional, for the last step: the offline model downloaded at home on good Wi-Fi (about 450 MB, see step 9)

Steps 2, 3 and 5 work on a phone alone. Steps 4 and 6 to 8 need the code, so use a laptop.

## Get Hisaab running
Duration: 0:05:00

Create your key first. Open https://aistudio.google.com/apikey, sign in, click **Create API key** and copy it.

On your phone, open https://hisaab.programmersingh.dev/app/. The setup screen asks for your key, then asks the Gemini API which free models with function calling your key can use and lists them. Pick **Gemini 3.8 Flash** and tap **Start chatting**.

If you have a laptop, run your own copy too. You'll edit it from step 6. Download the codelab code and unzip it.

<button>[Download starter code](https://github.com/theprogrammersingh/codelabs/archive/refs/heads/main.zip)</button>

Copy the starter somewhere you'll work, install the pinned dependencies and start the dev server:

```bash
cp -r codelabs-main/gemini-function-calling/starter ~/hisaab
cd ~/hisaab
npm ci
npm run dev
```

`npm ci` installs the exact versions in `package-lock.json`, so everyone gets the same build. Vite prints two URLs. Open the `Local` one on your laptop, or the `Network` one on your phone if it's on the same Wi-Fi. Tap **Open the app** and paste your key. The key is stored only in this browser's `localStorage` and is sent only to the Gemini API.

Check it works: type `add 250 for momo`. An expense card appears under the reply, and the **Expenses** tab shows it.

<aside class="negative">
Copying the key with a space before or after it is the most common setup error. If the setup screen says Google didn't accept the key, paste it again.
</aside>

## Watch the agent work
Duration: 0:05:00

Send these one at a time:

```text
I paid 120 for a bus yesterday
add 90 for chiya
delete the momo one
add some money
```

Under each reply, tap **see what the agent did**. That's the trace: every function Gemini asked for, the arguments it chose and the result your app sent back.

Look at what happened for each one:

- The bus became `addExpense` with `category: "travel"` and yesterday's date. The model worked the date out from the system instruction, which tells it today's date.
- "delete the momo one" took two calls. The model doesn't know any ids, so it called `listExpenses` first, found the id, then called `deleteExpense`.
- Before the delete ran, the app asked you to confirm. That sheet comes from the app, not the model. Send "delete the chiya one" and tap **No**: the trace shows **You said no** and nothing is deleted.
- "add some money" made no call at all. The model asked you for the amount, because the description of `addExpense` says to ask instead of guessing.

The model only ever chose a name and arguments. Every change to your data happened in your browser.

## Read the loop in the code
Duration: 0:05:00

Open the project in your editor. Three files make the agent. `src/agent/declarations.ts` is what Gemini sees. Here's `addExpense`:

```ts
const addExpense: Declaration = {
  name: 'addExpense',
  description:
    'Save one new expense when the user says they paid, spent or bought something. ' +
    'If the amount is missing or unclear, ask the user instead of guessing. ' +
    'Do not use this to change or remove an expense.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      amount: { type: 'number', description: 'Amount in rupees. More than 0, at most 1,000,000.' },
      category: { type: 'string', enum: [...CATEGORIES], description: 'The closest category. Use "other" if none fits.' },
      note: { type: 'string', description: 'A short label such as "Momo" or "Bus to Patan". At most 60 characters.' },
      date: { type: 'string', description: 'YYYY-MM-DD. Work out words like "yesterday" from today\'s date. Leave out for today.' },
    },
    required: ['amount', 'category', 'note'],
  },
};
```

The description says when to use the tool and when not to. The `enum` gives the model the exact categories, so it can't invent "groceries". `parametersJsonSchema` takes plain JSON Schema, so you don't need the SDK's `Type` helpers.

`src/agent/gemini-brain.ts` calls the Gemini API through the `@google/genai` SDK. One `generateContent` request carries the conversation, the system instruction and the declarations:

```ts
    response = await client.models.generateContent({
      model: getPrefs().model,
      contents,
      config: {
        systemInstruction: system,
        tools: declarations.length ? [{ functionDeclarations: declarations }] : undefined,
        abortSignal: signal, // Stop cancels the request in the browser
      },
    });
```

Gemini answers with text, or with `functionCall` parts. `src/agent/loop.ts` handles both. Stripped to its core, it does this:

```ts
  for (let step = 1; step <= MAX_STEPS; step++) {
    const decision = await brain.decide(contents, declarations, system, onPhase, signal);
    contents.push(decision.turn); // kept exactly as the brain returned it

    if (decision.kind === 'text') {
      return { reply: decision.text, history: trimHistory(contents), trace };
    }

    const responses = [];
    for (const call of decision.calls) {
      responses.push({ functionResponse: await runOne(call, guard, trace, update, onPhase) });
    }
    contents.push({ role: 'user', parts: responses });
  }
```

Each result goes back to Gemini as a `functionResponse` part in the next request, and Gemini decides again: another call, or a text answer. Every call goes through `runTool` in `src/agent/tools.ts`. It refuses tools that don't exist or are switched off, waits for a yes on risky ones, and turns any thrown error into `{ error }` so the model can read it and try again. `MAX_STEPS` is 6, so a confused model can't loop forever.

<aside class="positive">
The loop pushes Gemini's turn back unchanged. Newer Gemini models attach thought signatures to their turns, and the next request needs them.
</aside>

## Change the agent without code
Duration: 0:05:00

Open the **Studio** tab. Each change applies to your next message.

1. Under **Persona**, tap **Reply in Nepali**. Go back to Chat and ask "How much did I spend?". The persona is added to the end of the system instruction.
2. Under **Tools**, switch off `deleteExpense`, then ask "delete my last expense". The tool is no longer in the list sent to Gemini. If the model tries anyway, `runTool` refuses it and the trace shows **Blocked**.
3. Edit the description of `addExpense` to say "Never use this tool on Sundays.", then add an expense. The model reads descriptions as instructions.

Tap **Reset Studio** when you're done. That's three ways to change an agent's behaviour, and none of them touched its code. Descriptions matter more than most people expect.

## Declare a new tool
Duration: 0:04:00

First see the problem. Add three or four expenses, then ask:

```text
How much did I spend on food?
```

Open the trace. The model called `listExpenses` and added the amounts up itself. Models are bad at arithmetic, and the list is capped at 30, so this answer can be wrong. The app should do the maths.

Open `src/agent/declarations.ts` and add this declaration above `shareSummary`:

```ts
const getSummary: Declaration = {
  name: 'getSummary',
  description:
    'Get the total spent, the number of expenses and the total for each category, worked out by the app. ' +
    'Use it for any question about how much was spent, overall or in one category. ' +
    'Never add up amounts yourself. Pass a date for one day only; leave it out for everything.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      date: { type: 'string', description: 'YYYY-MM-DD to summarise one day. Leave out for all expenses.' },
    },
  },
};
```

Then add it to the `declarations` list at the bottom of the file, on the line below the `YOUR CHANGE GOES HERE` comment and above `shareSummary`:

```ts
  getSummary,
```

Save. Open **Studio** and `getSummary` now has its own card, because Studio builds its list from `declarations`. Gemini can see the tool, but the app can't run it yet. Ask the food question again. If the model picks `getSummary`, the trace shows it as **Blocked**, because `runTool` refuses any name it doesn't know.

## Write the tool
Duration: 0:06:00

Open `src/agent/tools.ts` and add this function after `deleteExpense`:

```ts
function getSummary(args: Args): ToolResult {
  const date = args.date ? String(args.date) : '';
  if (date && !isDate(date)) return { error: 'date must be written as YYYY-MM-DD.' };
  const list = store.getExpenses().filter((e) => !date || e.date === date);
  const byCategory: Record<string, number> = {};
  for (const e of list) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  const total = list.reduce((sum, e) => sum + e.amount, 0);
  return { period: date || 'all time', total, count: list.length, byCategory };
}
```

Register it in the `tools` object, on the line below the `YOUR CHANGE GOES HERE` comment:

```ts
  getSummary: { risky: false, run: getSummary },
```

`date` comes from the model, so it's checked with the same `isDate` helper the other tools use. A bad date returns an error the model can read and fix. `risky: false` because reading totals changes nothing.

Ask again:

```text
How much did I spend on food?
```

The trace now shows one `getSummary` call, and the answer matches the **Expenses** tab. Try "What did I spend yesterday?" and check the `date` argument the model sent.

<aside class="positive">
Fell behind? The finished code is in the <code>solution/</code> folder of the download. From the unzipped <code>codelabs-main/gemini-function-calling</code> folder, run <code>diff -ru starter/src solution/src</code> to see every change, or copy <code>solution/src</code> over your <code>src</code> and carry on.
</aside>

## Give the result a card
Duration: 0:04:00

Right now the summary only shows up as a sentence. Hisaab draws a card under each reply for every tool that ran. The model picks the tool, and the app picks the component that shows its result.

Create `src/components/SummaryCard.tsx`:

```tsx
// The card for getSummary: the total, then one bar per category, longest first.
// Concept: generative UI. The app worked out the numbers; this card draws them instead of the model describing them.
import { formatDay, formatRs } from '../lib/store';
import type { CardProps } from './ToolCards';
import styles from './ToolCards.module.css';

export function SummaryCard({ result }: CardProps) {
  const byCategory = Object.entries((result.byCategory as Record<string, number> | undefined) ?? {}).sort((a, b) => b[1] - a[1]);
  const total = Number(result.total ?? 0);
  const period = String(result.period ?? 'all time');
  if (!byCategory.length) return null;
  const largest = byCategory[0][1];
  return (
    <div className={styles.bars}>
      <p>
        <strong className={styles.amount}>{formatRs(total)}</strong>{' '}
        <span className="muted small">{period === 'all time' ? 'in total' : formatDay(period).toLowerCase()} · {Number(result.count ?? 0)} expenses</span>
      </p>
      {byCategory.map(([category, amount]) => (
        <div key={category} className={styles.bar}>
          <span className="small">{category}</span>
          <span className={styles.track}>
            <span className={styles.fill} style={{ width: `${(amount / largest) * 100}%` }} />
          </span>
          <span className={`small ${styles.amount}`}>{formatRs(amount)}</span>
        </div>
      ))}
    </div>
  );
}
```

In `src/components/ToolCards.tsx`, import it next to the other imports:

```tsx
import { SummaryCard } from './SummaryCard';
```

Then add one entry to the `CARDS` object, on the line below the bonus `YOUR CHANGE GOES HERE` comment:

```tsx
  getSummary: (props) => <SummaryCard {...props} />,
```

The styles (`bars`, `bar`, `track`, `fill`) are already in `ToolCards.module.css`. Ask "How much did I spend?" and a total with one bar per category appears under the reply. The bars come from your tool's result, not from anything the model wrote, so they're always right.

## Go offline and wrap up
Duration: 0:04:00

The same tools run with no internet. In **Settings**, tap **Download for offline use**. It's about 450 MB, so do it at home on good Wi-Fi, not at the venue. Then pick **On-device (offline)** under **Brain**, turn on airplane mode and send `add 250 for lunch`.

The offline brain is FunctionGemma 270M, fine-tuned on Hisaab's tools and running in a Web Worker with Transformers.js. Only `decide()` changed. Declarations, `runTool`, the confirmation sheet and the trace are the same code. It's in beta and makes mistakes on unusual wording, which is exactly why `runTool` validates everything.

One thing before you publish an app like this. Your key lives in the browser, which is fine for your own key on your own phone. Ship your key inside a public app and any visitor can copy it from DevTools. Move the Gemini API call to a server route first. Only `gemini-brain.ts` changes, and the tools and the loop stay in the browser.

You now have an agent that calls your app's functions through the Gemini API, a guard around every call, and a tool you wrote yourself.

Where to go next:

- Move the key to a server: the [Taking it to production](https://github.com/theprogrammersingh/hisaab#taking-it-to-production-move-the-key-to-a-server) section of the Hisaab README
- Read the Gemini API [function calling guide](https://ai.google.dev/gemini-api/docs/generate-content/function-calling), including forced calls and parallel calls
- Let browser agents find your tools without your own loop: [Make your web app agent ready with WebMCP](https://codelabs.programmersingh.dev/webmcp-expense-tracker/)
- See how the offline model was trained: the `training/` folder on the [Hisaab solution branch](https://github.com/theprogrammersingh/hisaab/tree/solution/training)
