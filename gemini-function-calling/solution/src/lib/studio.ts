// Agent Studio settings: a persona, and for each tool an on/off switch and an edited description.
// Concept: change what the model sees and you change what it does, with no code at all.
import { persisted } from './persisted';

export const PERSONA_MAX = 300;
export const DESCRIPTION_MAX = 400;

export const PERSONA_PRESETS = [
  { label: 'Reply in Nepali', text: 'Always reply in Nepali (Devanagari script).' },
  { label: 'Reply in Hindi', text: 'Always reply in Hindi (Devanagari script).' },
  { label: 'Reply in Punjabi', text: 'Always reply in Punjabi (Gurmukhi script).' },
  { label: 'Be extra brief', text: 'Reply in as few words as possible.' },
  { label: 'Cheerful coach', text: 'Be cheerful and encouraging, and add one short saving tip when it fits.' },
];

export type ToolSetting = { enabled: boolean; description?: string };
export type StudioSettings = { persona: string; tools: Record<string, ToolSetting> };

const studio = persisted<StudioSettings>('hisaab.studio', () => ({ persona: '', tools: {} }));

export const useStudio = studio.use;
export const getStudio = studio.get;

export function setPersona(text: string) {
  studio.set({ ...studio.get(), persona: text.slice(0, PERSONA_MAX) });
}

function updateTool(name: string, patch: Partial<ToolSetting>) {
  const current = studio.get();
  const tool = { ...(current.tools[name] ?? { enabled: true }), ...patch };
  studio.set({ ...current, tools: { ...current.tools, [name]: tool } });
}

export function setToolEnabled(name: string, enabled: boolean) {
  updateTool(name, { enabled });
}

// An empty description means "use the default one from declarations.ts".
export function setToolDescription(name: string, description: string) {
  updateTool(name, { description: description.slice(0, DESCRIPTION_MAX) });
}

export function isToolEnabled(name: string): boolean {
  return studio.get().tools[name]?.enabled !== false;
}

export function resetStudio() {
  studio.set({ persona: '', tools: {} });
}
