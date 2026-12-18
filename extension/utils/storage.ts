import type { AIProfile, HistoryEntry, LectoraSettings, ProviderPreset } from './types';

const SETTINGS_KEY = 'lectoraSettingsV1';
const HISTORY_KEY = 'lectoraHistoryV1';

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    provider: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
    hint: 'Modèles GPT-4o, GPT-4.1 et o3-mini',
  },
  {
    id: 'groq',
    label: 'Groq',
    provider: 'openai-compatible',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
    hint: 'Inférence ultra-rapide Llama 3.3 & Qwen',
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    provider: 'openai-compatible',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    requiresKey: true,
    hint: 'Modèles européens Mistral Small / Large',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    provider: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct',
    requiresKey: true,
    hint: 'Passerelle unifiée multi-modèles',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (Local)',
    provider: 'openai-compatible',
    baseUrl: 'http://localhost:1234/v1',
    defaultModel: 'local-model',
    requiresKey: false,
    hint: 'Serveur local compatible OpenAI sans clé requise',
  },
  {
    id: 'custom',
    label: 'Endpoint personnalisé',
    provider: 'openai-compatible',
    baseUrl: 'https://',
    defaultModel: '',
    requiresKey: true,
    hint: 'vLLM, Together, DeepSeek ou passerelle d’entreprise',
  },
];

export const DEFAULT_PROFILES: AIProfile[] = [
  {
    id: 'ollama-local',
    name: 'Ollama Local',
    provider: 'ollama',
    baseUrl: 'http://localhost:11434',
    apiKey: '',
    model: 'llama3.2',
  },
  {
    id: 'openai-default',
    name: 'OpenAI (API)',
    provider: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
    presetId: 'openai',
  },
];

export const DEFAULT_SETTINGS: LectoraSettings = {
  activeProvider: 'ollama',
  activeProfileId: 'ollama-local',
  profiles: DEFAULT_PROFILES,
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.2',
  openAiBaseUrl: 'https://api.openai.com/v1',
  openAiApiKey: '',
  openAiModel: 'gpt-4o-mini',
  openAiPresetId: 'openai',
  temperature: 0.3,
  defaultTargetLanguage: 'Français',
  defaultTranslationMode: 'sidepanel',
  customSystemPrompt: '',
  theme: 'light',
};

export function syncFieldsFromProfile(settings: LectoraSettings, profile: AIProfile): LectoraSettings {
  if (profile.provider === 'ollama') {
    return {
      ...settings,
      activeProvider: 'ollama',
      activeProfileId: profile.id,
      ollamaBaseUrl: profile.baseUrl,
      ollamaModel: profile.model,
    };
  }
  return {
    ...settings,
    activeProvider: 'openai-compatible',
    activeProfileId: profile.id,
    openAiBaseUrl: profile.baseUrl,
    openAiApiKey: profile.apiKey,
    openAiModel: profile.model,
    openAiPresetId: profile.presetId ?? settings.openAiPresetId,
  };
}

export async function loadSettings(): Promise<LectoraSettings> {
  const result = await browser.storage.local.get(SETTINGS_KEY);
  const saved = result[SETTINGS_KEY] as Partial<LectoraSettings> | undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    profiles:
      Array.isArray(saved?.profiles) && saved.profiles.length > 0
        ? saved.profiles
        : DEFAULT_PROFILES,
  };
}

export async function saveSettings(settings: LectoraSettings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: settings });
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  const result = await browser.storage.local.get(HISTORY_KEY);
  const saved = result[HISTORY_KEY];
  return Array.isArray(saved) ? (saved as HistoryEntry[]) : [];
}

export async function saveHistory(entries: HistoryEntry[]): Promise<void> {
  await browser.storage.local.set({ [HISTORY_KEY]: entries.slice(0, 40) });
}

export function downloadMarkdownFile(title: string, url: string, body: string): void {
  const safeSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const md = `# ${title}\n\nSource : ${url}\n\n---\n\n${body}\n`;
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = `${safeSlug || 'lectora-export'}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}
