# Hisaab: give your app hands

Hisaab (हिसाब, "keeping account" in Nepali and Hindi) is a mobile-first PWA expense tracker with an AI agent that does things by calling the app's own functions. You chat ("I paid 120 for a bus yesterday"), the model decides which function to call, and your browser runs it. Every call shows up in a trace under the reply.

It is the teaching app for the **"Hisaab: Give Your App Hands"** Build Zone at DevFest Nepal 2026 (GDG Kathmandu, 5 December 2026).

- **Live app:** https://hisaab.programmersingh.dev/app/
- **About page:** https://hisaab.programmersingh.dev/

The app is front end only and bring-your-own-key: you paste your own free Gemini API key, it stays in your browser, and the app calls Gemini directly. A second brain, in beta, makes the same decisions with no internet: FunctionGemma 270M, fine-tuned for Hisaab's tools and running on your device with Transformers.js. It's only partly trained so far, so it makes lots of mistakes.

## Start in 2 minutes

**On your phone (no code):** open the live app, follow the link to [aistudio.google.com/apikey](https://aistudio.google.com/apikey), create a key, paste it, and start chatting.

**On your laptop (Node.js 20+):**

```bash
git clone https://github.com/theprogrammersingh/hisaab.git
cd hisaab
npm install
npm run dev
```

Open the URL Vite prints, then tap **Open the app**. The setup screen asks for your key, then lists the free-tier Gemini and Gemma models with function calling that the key can use (the list is `FREE_MODELS` in `src/agent/models.ts`, taken from Google's pricing page; the app asks Google which of them the key can reach). Pick one and tap **Start chatting**. Or download the offline model on the same screen and tap **Start offline**. To try it on your phone, open the `Network` URL Vite prints while both devices are on the same Wi-Fi.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload, reachable from your phone on the same network |
| `npm run build` | Type-checks, then builds static files into `dist/` |
| `npm run preview` | Serves `dist/` locally, with the service worker |

## Where everything lives

Each workshop idea lives in exactly one file.

| You want to see... | Open |
| --- | --- |
| What the model sees: tool names, descriptions, parameters | [`src/agent/declarations.ts`](src/agent/declarations.ts) |
| What the app does when a tool is called, and the guardrails | [`src/agent/tools.ts`](src/agent/tools.ts) |
| The agent loop: decide, run tools, repeat (max 6 steps) | [`src/agent/loop.ts`](src/agent/loop.ts) |
| The system instruction | [`src/agent/prompt.ts`](src/agent/prompt.ts) |
| Calling Gemini with your key | [`src/agent/gemini-brain.ts`](src/agent/gemini-brain.ts) |
| The offline brain (FunctionGemma 270M in a Web Worker, beta) | [`src/agent/offline-brain.ts`](src/agent/offline-brain.ts), [`src/agent/offline.worker.ts`](src/agent/offline.worker.ts) |
| Saving, reading and forgetting your key | [`src/lib/key.ts`](src/lib/key.ts) |
| Expenses in `localStorage` | [`src/lib/store.ts`](src/lib/store.ts) |
| Agent Studio settings | [`src/lib/studio.ts`](src/lib/studio.ts) |
| Cards under each reply (generative UI) | [`src/components/ToolCards.tsx`](src/components/ToolCards.tsx) |
| The message box and the Stop button | [`src/components/Composer.tsx`](src/components/Composer.tsx) |
| The screens | [`src/components/`](src/components/) |
| Design tokens (Be Programming Nerd design system) | [`src/styles/tokens.css`](src/styles/tokens.css) |
| Offline app shell | [`public/sw.js`](public/sw.js) |
| Update prompt ("A new version is ready") | [`src/lib/update.ts`](src/lib/update.ts) |
| Install prompt for every browser | [`src/lib/platform.ts`](src/lib/platform.ts), [`src/components/InstallSheet.tsx`](src/components/InstallSheet.tsx) |

```
User message
   │
   ▼
loop.ts ──► brain.decide(conversation, declarations, system instruction)
   ▲             │
   │             ├── text ──────────────► show the reply, stop
   │             └── tool calls
   │                    │
   │                    ▼
   └──── results ◄── runTool() in tools.ts
                      (validate → confirm if risky → run in the browser)
```

The model only *asks*. The browser checks every argument, refuses tools that don't exist or are switched off, waits for your "Yes" before anything risky, and turns errors into `{ error }` results the model can read.

**Generative UI.** Under each reply, every tool that ran gets a live card: the expense it added (with **Undo**), the list it found (with a delete button per row), the expense it deleted (with **Undo**), the text it shared. The model picks the tool; the app picks the component that shows its result. The cards come from the trace, not from the model, so they work the same with Gemini and the on-device model, and they stay in step with your data.

**Stop.** While the agent works, the send button turns into **Stop**. It cancels the request to Gemini, or ends the on-device model's reply early, and answers "Stopped.". Tools that already ran stay done; an open "Are you sure?" sheet counts as no.

**By hand, too.** The agent is one way in, not the only one. On the Expenses screen, **Add** opens a form, tapping an expense edits it, and the bin deletes it (with **Undo** in the toast). A new install starts with an empty list, and the chat's suggestion chips only offer questions and deletes once there is something to ask about.

**IDs.** Each expense has a UUID. Tools show models only its first 8 characters, which they copy back reliably, and `deleteExpense` finds the expense from those.

## The tools

| Tool | Parameters | Risky | Returns |
| --- | --- | --- | --- |
| `addExpense` | `amount` (>0, ≤1,000,000), `category`, `note` (≤60), `date` (YYYY-MM-DD, optional) | No | `{ ok, expense }` or `{ error }` |
| `listExpenses` | `category` (optional) | No | `{ count, expenses }`, newest first, max 30 |
| `deleteExpense` | `id` (the 8-character id from `listExpenses`) | Yes | `{ ok, deleted }` or `{ error }` |
| `getSummary` | `date` (optional) | No | `{ period, total, count, byCategory }` |
| `shareSummary` | `text` (≤300) | Yes | `{ ok }` or `{ error }` (needs https and a share sheet) |

Categories are `food`, `travel`, `bills`, `shopping` and `other`. Amounts are in rupees.

## Workshop tracks

### Track A: change the agent without code (everyone)

Open **Studio** in the app.

1. Tap the **Reply in Nepali** preset (or Hindi, or Punjabi), go back to Chat and ask "How much did I spend?". The persona is added to the system instruction. It works with Gemini only: the on-device model was trained in English.
2. Add an expense or two first (tell the agent, or tap **Add** on the Expenses screen). Then switch off `deleteExpense` and ask "Delete my last expense". The tool disappears from what the model sees, and if it calls it anyway the trace shows it as **Blocked**.
3. Rewrite the description of `addExpense`, for example "Never use this tool on Sundays." Descriptions are instructions: the model reads them to decide.

Every change applies to your next message. **Reset Studio** puts everything back.

### Track B: give the agent a new hand (developers)

The `main` branch is the starter: it has no `getSummary` tool, so "How much did I spend on food?" makes the model list everything and add it up itself, which goes wrong easily. Your job is to add `getSummary` so the app does the maths.

1. In `src/agent/declarations.ts`, find `// 🛠 YOUR CHANGE GOES HERE`. Declare a tool called `getSummary` with an optional `date` parameter (YYYY-MM-DD) and a description that says when to use it, then add it to the `declarations` list.
2. In `src/agent/tools.ts`, find the same marker. Write a `getSummary(args)` function that validates `date`, filters the expenses, and returns `{ period, total, count, byCategory }`. Register it in `tools` with `risky: false`.
3. Add a few expenses, ask "How much did I spend on food?" and open the trace: you should see one `getSummary` call.
4. Bonus: give it a card. In `src/components/ToolCards.tsx`, find the marker and add a `getSummary` entry that shows the total and a bar per category.

Stuck? Compare with the `solution` branch: `git diff main solution`.

Stretch: ask the agent to share your spending summary. `shareSummary` opens your phone's share sheet; it needs https, so try it on the hosted app.

### Track C: go offline (download at home first)

1. In **Settings**, tap **Download for offline use**. It shows the size first (about 450 MB) and a progress ring. **Please do this at home on Wi-Fi**: forty phones on venue Wi-Fi won't manage it.
2. Switch the brain to **On-device**. The header badge changes.
3. Turn on airplane mode and say "add 250 for lunch".

The offline brain uses the same declarations, prompt, tools and loop; only `decide()` changes. It's a fine-tune of Google's FunctionGemma 270M, still in beta: it gets common requests right but makes lots of mistakes on unusual wording, and the confirmation sheet and validation catch the worst of them. The training code is in `training/` on the `solution` branch. To use the previous offline model, Qwen3-0.6B, set localStorage `hisaab.offlineModel` to `qwen` and reload.

No Gemini key? If you are under 18 or have no Google account, pair up with someone who has one and work on one phone.

## Taking it to production: move the key to a server

Bring-your-own-key is fine for a workshop and for personal use. It is **not** fine for a public app with one shared key, because anyone can read a key that lives in the browser. To publish an app like this, move the key to a server. Only `gemini-brain.ts` changes; the tools and the loop stay in the browser.

A Next.js route handler, `app/api/agent/route.ts`:

```ts
import { GoogleGenAI } from '@google/genai';
import { declarations } from '@/agent/declarations';
import { systemInstruction } from '@/agent/prompt';

// Server-only: never use NEXT_PUBLIC_ (or any client-exposed variable) for the key.
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 50_000) return new Response('Too large', { status: 413 });
  const { contents } = JSON.parse(body);

  // The server owns the tool list and the prompt, so nobody can use this route
  // as a free Gemini proxy with their own tools.
  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents,
    config: { systemInstruction: systemInstruction(''), tools: [{ functionDeclarations: declarations }] },
  });
  return Response.json({ turn: response.candidates?.[0]?.content }); // Gemini's turn, unchanged
}
```

Then `decide()` in `gemini-brain.ts` posts `{ contents }` to `/api/agent` instead of calling Gemini. Before you ship:

- Rate-limit the route (for example 20 requests a minute per IP) and cap the request size.
- Set a spending alert on the key in Google Cloud.
- No server of your own? Use Firebase AI Logic with App Check instead.

## Privacy and security

- Expenses, Studio settings and your key are stored only in `localStorage` on your device.
- The key is sent only to the Gemini API (in a request header, never in a URL), never logged and never shown in the trace. Settings shows only its last 4 characters, and **Forget key** removes it.
- In Gemini mode, the conversation, including any expenses the agent lists, goes to Google's Gemini API under your key. In On-device mode nothing leaves the device.
- No accounts, analytics, cookies or third-party scripts. The repository contains no key.

## Deploying

`npm run build` produces static files in `dist/` that any static host can serve. This repo deploys the `solution` branch to GitHub Pages with [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), on the custom domain https://hisaab.programmersingh.dev (set in `public/CNAME`). The site is built for the domain root; to serve it from a sub-path such as `username.github.io/hisaab/`, build with `BASE=/hisaab/ npm run build`.

## Tech

Vite, React and TypeScript, with four runtime dependencies: `react`, `react-dom`, `@google/genai` (loaded only when you send your first message) and `@huggingface/transformers` (loaded only inside the offline worker). No state library, UI kit or CSS framework: `useSyncExternalStore` and plain CSS Modules.

## Credits

- Design: the Be Programming Nerd design system. Logo files are used as supplied.
- Fonts: Noto Sans and JetBrains Mono, SIL Open Font License, self-hosted.
- Icons: [Lucide](https://lucide.dev), ISC licence.
- Offline model: [hisaab-functiongemma](https://huggingface.co/programmersingh/hisaab-functiongemma), a fine-tune of Google's [FunctionGemma 270M](https://huggingface.co/google/functiongemma-270m-it), provided under the [Gemma Terms of Use](https://ai.google.dev/gemma/terms); run with [Transformers.js](https://huggingface.co/docs/transformers.js). The earlier offline model, [Qwen3-0.6B](https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX), is Apache 2.0.

## Licence

MIT. See [LICENSE](LICENSE).

`succeed & help others succeed`
