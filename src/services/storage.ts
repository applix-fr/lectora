import type { LectoraSettings, ProviderPreset } from '../types/lectora';

const STORAGE_KEY = 'lectora.settings.v1';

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

export const DEFAULT_SETTINGS: LectoraSettings = {
  activeProvider: 'ollama',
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

export function loadSettings(): LectoraSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LectoraSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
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
