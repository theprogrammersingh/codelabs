// The Chat screen: talk to the agent, watch it work, and open the trace under each reply.
// Concept: this is where the loop runs. One message in, any number of tool calls, one reply out.
import { useEffect, useRef, useState } from 'react';
import { runAgent } from '../agent/loop';
import { activeDeclarations } from '../agent/declarations';
import { systemInstruction } from '../agent/prompt';
import { geminiBrain } from '../agent/gemini-brain';
import { offlineBrain } from '../agent/offline-brain';
import { BrainError, type TraceEvent, type Turn } from '../agent/types';
import { getStudio, isToolEnabled } from '../lib/studio';
import { usePrefs } from '../lib/prefs';
import { AI_STUDIO_URL } from '../lib/key';
import { askToConfirm, cancelConfirm } from './ConfirmSheet';
import { Icon, Robot } from './Icons';
import { Composer } from './Composer';
import { Loader } from './Loader';
import { ToolCards } from './ToolCards';
import { Trace } from './Trace';
import styles from './Chat.module.css';

type Message = {
  id: number; role: 'user' | 'agent'; text: string; trace?: TraceEvent[]; error?: BrainError['kind']; stopped?: boolean;
};

export function Chat({ onOpenSettings, onOpenExpenses }: { onOpenSettings: () => void; onOpenExpenses: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState('');
  const history = useRef<Turn[]>([]); // the conversation the brain sees, kept for follow-ups
  const stopper = useRef<AbortController | null>(null); // Stop aborts the request in progress
  const end = useRef<HTMLDivElement>(null);
  const { brain } = usePrefs();

  // Keep the newest message in view by scrolling the screen's own container (not the whole page).
  useEffect(() => {
    const scroller = end.current?.closest('main');
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [messages, busy, phase]);

  const addMessage = (message: Omit<Message, 'id'>) => setMessages((list) => [...list, { ...message, id: Date.now() + list.length }]);

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    addMessage({ role: 'user', text });
    setBusy(true);
    let trace: TraceEvent[] = [];
    const studio = getStudio(); // Studio changes apply from the next message
    const controller = new AbortController();
    stopper.current = controller;
    controller.signal.addEventListener('abort', cancelConfirm); // an open "Are you sure?" sheet counts as no
    try {
      const result = await runAgent(history.current, text, {
        brain: brain === 'offline' ? offlineBrain : geminiBrain,
        declarations: activeDeclarations(studio),
        // The persona is for Gemini: the small on-device model was trained in English, without one.
        system: systemInstruction(brain === 'offline' ? '' : studio.persona),
        guard: { isEnabled: isToolEnabled, confirm: askToConfirm },
        onTrace: (latest) => (trace = latest),
        onPhase: setPhase,
        signal: controller.signal,
      });
      history.current = result.history;
      addMessage({ role: 'agent', text: result.reply, trace: result.trace, stopped: result.stopped });
    } catch (err) {
      const error = err instanceof BrainError ? err : new BrainError('Something went wrong. Please try again.');
      addMessage({ role: 'agent', text: error.message, trace, error: error.kind });
    } finally {
      stopper.current = null;
      setBusy(false);
      setPhase('');
    }
  }

  function newChat() {
    history.current = [];
    setMessages([]);
  }

  return (
    <section className={styles.chat} aria-labelledby="chat-title">
      <div className={styles.top}>
        <h2 id="chat-title" className="visually-hidden">Chat</h2>
        <button className="btn btn-ghost" onClick={newChat} disabled={busy || !messages.length}>
          <Icon name="plus" /> New chat
        </button>
      </div>

      <div className={styles.log} role="log" aria-live="polite">
        {!messages.length && (
          <div className={styles.empty}>
            <Robot size={56} />
            <p>Tell me what you spent, ask about your spending, or ask me to delete something.</p>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`${styles.bubble} ${styles[m.role]} ${m.error ? styles.error : ''} ${m.stopped ? styles.stopped : ''}`}>
            {m.error && <Icon name="error" className={`icon ${styles.errorIcon}`} />}
            <p>{m.text}</p>
            {m.error === 'key' && (
              <p className={styles.links}>
                <a href={AI_STUDIO_URL} target="_blank" rel="noreferrer">Get a free key from AI Studio</a>
                <button className={styles.linkButton} onClick={onOpenSettings}>Open Settings</button>
              </p>
            )}
            {m.trace && <ToolCards trace={m.trace} onOpenExpenses={onOpenExpenses} />}
            {m.trace && <Trace trace={m.trace} />}
          </div>
        ))}
        {busy && (
          <div className={`${styles.bubble} ${styles.agent}`}>
            <Loader text={phase || 'Thinking…'} />
          </div>
        )}
        <div ref={end} />
      </div>

      <Composer busy={busy} onSend={send} onStop={() => stopper.current?.abort()} />
    </section>
  );
}
