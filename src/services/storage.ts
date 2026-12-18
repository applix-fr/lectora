import type { AIProfile, HistoryEntry, LectoraSettings, ProviderPreset } from '../types/lectora';

const STORAGE_KEY = 'lectora.settings.v1';
const HISTORY_KEY = 'lectora.history.v1';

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
    hint: 'Passerelle unifiée multi-modèles open & propriétaires',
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
  useServerProxyInSimulator: true,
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

export function loadSettings(): LectoraSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LectoraSettings>;
    const merged: LectoraSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      profiles:
        Array.isArray(parsed.profiles) && parsed.profiles.length > 0
          ? parsed.profiles
          : DEFAULT_PROFILES,
    };
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: LectoraSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // ignore quota errors
  }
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
