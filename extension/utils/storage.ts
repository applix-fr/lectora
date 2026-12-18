import type { LectoraSettings } from './types';

const SETTINGS_KEY = 'lectora.settings.v1';

export const DEFAULT_SETTINGS: LectoraSettings = {
  activeProvider: 'ollama',
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.2',
  openAiBaseUrl: 'https://api.openai.com/v1',
  openAiApiKey: '',
  openAiModel: 'gpt-4o-mini',
  temperature: 0.3,
  defaultTargetLanguage: 'Français',
  defaultTranslationMode: 'sidepanel',
  customSystemPrompt: '',
  theme: 'light',
};

export async function loadExtensionSettings(): Promise<LectoraSettings> {
  const result = await browser.storage.local.get(SETTINGS_KEY);
  const stored = (result[SETTINGS_KEY] ?? {}) as Partial<LectoraSettings>;
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function saveExtensionSettings(settings: LectoraSettings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: settings });
}
