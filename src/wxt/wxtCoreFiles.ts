import type { WxtFileEntry } from './wxtTypes';

export const WXT_CORE_FILES: WxtFileEntry[] = [
  {
    path: 'package.json',
    language: 'json',
    description: 'Dépendances WXT, React 19, Tailwind v4 et scripts Chrome + Firefox.',
    content: `{
  "name": "lectora-wxt-extension",
  "version": "1.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt build",
    "build:firefox": "wxt build -b firefox",
    "zip": "wxt zip",
    "zip:firefox": "wxt zip -b firefox",
    "compile": "tsc --noEmit",
    "postinstall": "wxt prepare"
  },
  "dependencies": {
    "lucide-react": "^0.469.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@wxt-dev/module-react": "^1.1.5",
    "tailwindcss": "^4.0.0",
    "typescript": "^5.7.2",
    "wxt": "^0.19.29"
  }
}
`,
  },
  {
    path: 'wxt.config.ts',
    language: 'ts',
    description:
      'Manifeste WXT optimisé Chrome Web Store & Firefox : permissions minimales activeTab + scripting, optional_host_permissions, icônes HD et raccourcis clavier.',
    content: `import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: ({ browser }) => {
    const shared = {
      name: 'Lectora — Traduire, Résumer & Q&A IA',
      short_name: 'Lectora',
      description:
        'Traduisez (en place HTML ou panneau latéral), résumez et interrogez vos pages web avec Ollama local ou toute API compatible OpenAI.',
      version: '1.1.0',
      icons: {
        16: '/icon/16.png',
        32: '/icon/32.png',
        48: '/icon/48.png',
        128: '/icon/128.png',
      },
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      action: {
        default_title: 'Ouvrir Lectora (Alt+L)',
      },
    };

    if (browser === 'firefox') {
      return {
        ...shared,
        permissions: [
          'storage',
          'activeTab',
          'scripting',
          'contextMenus',
          'http://localhost/*',
          'http://127.0.0.1/*',
        ],
        optional_permissions: ['https://*/*', 'http://*/*'],
        commands: {
          _execute_browser_action: {
            suggested_key: { default: 'Alt+L' },
            description: 'Ouvrir le panneau Lectora',
          },
          'translate-page-inline': {
            suggested_key: { default: 'Alt+T' },
            description: 'Traduire la page active en place (HTML)',
          },
          'summarize-page': {
            suggested_key: { default: 'Alt+S' },
            description: 'Résumer la page active',
          },
        },
        sidebar_action: {
          default_panel: 'sidepanel.html',
          default_title: 'Lectora',
          open_at_install: false,
        },
        browser_specific_settings: {
          gecko: {
            id: 'lectora@extension.local',
            strict_min_version: '115.0',
          },
        },
      };
    }

    return {
      ...shared,
      permissions: ['storage', 'activeTab', 'scripting', 'contextMenus', 'sidePanel'],
      host_permissions: ['http://localhost/*', 'http://127.0.0.1/*'],
      optional_host_permissions: ['https://*/*', 'http://*/*'],
      commands: {
        _execute_action: {
          suggested_key: { default: 'Alt+L' },
          description: 'Ouvrir le panneau Lectora',
        },
        'translate-page-inline': {
          suggested_key: { default: 'Alt+T' },
          description: 'Traduire la page active en place (HTML)',
        },
        'summarize-page': {
          suggested_key: { default: 'Alt+S' },
          description: 'Résumer la page active',
        },
      },
      side_panel: {
        default_path: 'sidepanel.html',
      },
    };
  },
});
`,
  },
  {
    path: 'tsconfig.json',
    language: 'json',
    description: 'Configuration TypeScript héritant des types WXT auto-générés.',
    content: `{
  "extends": "./.wxt/tsconfig.json",
  "compilerOptions": {
    "strict": true,
    "jsx": "react-jsx"
  }
}
`,
  },
  {
    path: 'entrypoints/background.ts',
    language: 'ts',
    description:
      'Service worker gérant les menus contextuels, raccourcis clavier (Alt+L, Alt+T, Alt+S), Side Panel Chrome/Firefox et ouverture des Options.',
    content: `import type { ContextTriggerPayload } from '../utils/types';

export default defineBackground(() => {
  const MENU_IDS = {
    TRANSLATE_SELECTION: 'lectora-translate-selection',
    TRANSLATE_PAGE_INLINE: 'lectora-translate-page-inline',
    SUMMARIZE_SELECTION: 'lectora-summarize-selection',
    QA_SELECTION: 'lectora-qa-selection',
    SUMMARIZE_PAGE: 'lectora-summarize-page',
    OPEN_OPTIONS: 'lectora-open-options',
  } as const;

  const getSessionStore = () => browser.storage.session ?? browser.storage.local;

  const openNativeSidebar = async (tab?: chrome.tabs.Tab) => {
    if (import.meta.env.FIREFOX) {
      await browser.sidebarAction.open();
      return;
    }
    if (tab?.windowId !== undefined) {
      await browser.sidePanel.open({ windowId: tab.windowId });
    } else if (tab?.id !== undefined) {
      await browser.sidePanel.open({ tabId: tab.id });
    }
  };

  const dispatchTrigger = async (payload: ContextTriggerPayload, tab?: chrome.tabs.Tab) => {
    await getSessionStore().set({ lectoraPendingTrigger: payload });
    await openNativeSidebar(tab);
    browser.runtime.sendMessage({ type: 'CONTEXT_TRIGGER', payload }).catch(() => {});
  };

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      browser.contextMenus.create({
        id: MENU_IDS.TRANSLATE_SELECTION,
        title: 'Lectora : Traduire la sélection',
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.TRANSLATE_PAGE_INLINE,
        title: 'Lectora : Traduire la page en place (HTML)',
        contexts: ['page'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.SUMMARIZE_SELECTION,
        title: 'Lectora : Résumer ce passage',
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.QA_SELECTION,
        title: 'Lectora : Poser une question sur ce texte',
        contexts: ['selection'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.SUMMARIZE_PAGE,
        title: 'Lectora : Résumer toute la page',
        contexts: ['page'],
      });
      browser.contextMenus.create({
        id: MENU_IDS.OPEN_OPTIONS,
        title: 'Lectora : Options & Profils IA (onglet persistant)',
        contexts: ['page', 'selection', 'action'],
      });
    });

    if (!import.meta.env.FIREFOX && browser.sidePanel?.setPanelBehavior) {
      void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  });

  browser.action.onClicked.addListener(async (tab) => {
    await openNativeSidebar(tab);
  });

  browser.commands.onCommand.addListener(async (command) => {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (command === 'translate-page-inline') {
      await dispatchTrigger(
        {
          action: 'translate',
          scope: 'page',
          forceInlineDom: true,
          timestamp: Date.now(),
        },
        activeTab
      );
      return;
    }
    if (command === 'summarize-page') {
      await dispatchTrigger(
        {
          action: 'summarize',
          scope: 'page',
          timestamp: Date.now(),
        },
        activeTab
      );
    }
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === MENU_IDS.OPEN_OPTIONS) {
      await browser.runtime.openOptionsPage();
      return;
    }

    const actionMap: Record<
      string,
      { action: 'translate' | 'summarize' | 'qa'; scope: 'selection' | 'page'; forceInlineDom?: boolean }
    > = {
      [MENU_IDS.TRANSLATE_SELECTION]: { action: 'translate', scope: 'selection' },
      [MENU_IDS.TRANSLATE_PAGE_INLINE]: { action: 'translate', scope: 'page', forceInlineDom: true },
      [MENU_IDS.SUMMARIZE_SELECTION]: { action: 'summarize', scope: 'selection' },
      [MENU_IDS.QA_SELECTION]: { action: 'qa', scope: 'selection' },
      [MENU_IDS.SUMMARIZE_PAGE]: { action: 'summarize', scope: 'page' },
    };

    const mapped = actionMap[String(info.menuItemId)];
    if (!mapped) return;

    await dispatchTrigger(
      {
        action: mapped.action,
        scope: mapped.scope,
        selectionText: info.selectionText || '',
        forceInlineDom: mapped.forceInlineDom,
        timestamp: Date.now(),
      },
      tab
    );
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'OPEN_OPTIONS_PAGE') {
      void browser.runtime.openOptionsPage();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });
});
`,
  },
  {
    path: 'utils/types.ts',
    language: 'ts',
    description: 'Types TypeScript partagés : profils IA, modes de traduction HTML, historique et déclencheurs.',
    content: `export type AIProviderType = 'ollama' | 'openai-compatible';
export type ThemeMode = 'light' | 'dark';
export type SidePanelTab = 'translate' | 'summarize' | 'qa' | 'history';
export type TranslationTone = 'faithful' | 'natural' | 'simplified';
export type TranslationMode = 'sidepanel' | 'inline-dom';
export type SummaryFormat = 'bullets' | 'executive' | 'outline';
export type SummaryLength = 'concise' | 'balanced' | 'detailed';

export interface ProviderPreset {
  id: string;
  label: string;
  provider: AIProviderType;
  baseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  hint: string;
}

export interface AIProfile {
  id: string;
  name: string;
  provider: AIProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  presetId?: string;
}

export interface LectoraSettings {
  activeProvider: AIProviderType;
  activeProfileId: string;
  profiles: AIProfile[];
  ollamaBaseUrl: string;
  ollamaModel: string;
  openAiBaseUrl: string;
  openAiApiKey: string;
  openAiModel: string;
  openAiPresetId: string;
  temperature: number;
  defaultTargetLanguage: string;
  defaultTranslationMode: TranslationMode;
  customSystemPrompt: string;
  theme: ThemeMode;
}

export interface ExtractedPage {
  title: string;
  url: string;
  domain: string;
  selection: string;
  content: string;
  wordCount: number;
}

export interface DomBlockItem {
  index: number;
  text: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  scopeLabel?: string;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  kind: 'translate' | 'summarize';
  title: string;
  url: string;
  language: string;
  model: string;
  content: string;
  createdAt: number;
}

export interface ContextTriggerPayload {
  action: 'translate' | 'summarize' | 'qa';
  scope: 'selection' | 'page';
  selectionText?: string;
  forceInlineDom?: boolean;
  timestamp: number;
}
`,
  },
  {
    path: 'utils/storage.ts',
    language: 'ts',
    description:
      'Persistance browser.storage.local pour profils IA multiples, langue par défaut Français, historique et export Markdown.',
    content: `import type { AIProfile, HistoryEntry, LectoraSettings, ProviderPreset } from './types';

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
  const md = \`# \${title}\\n\\nSource : \${url}\\n\\n---\\n\\n\${body}\\n\`;
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = \`\${safeSlug || 'lectora-export'}.md\`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}
`,
  },
  {
    path: 'utils/prompts.ts',
    language: 'ts',
    description:
      'Constructeurs de prompts éditoriaux pour traduction, traduction HTML par lots [[[B0]]], synthèse et Q&A.',
    content: `import type { DomBlockItem, SummaryFormat, SummaryLength, TranslationTone } from './types';

export interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const TARGET_LANGUAGES = [
  'Français',
  'English',
  'Español',
  'Deutsch',
  'Italiano',
  'Português',
  '日本語',
  'العربية',
] as const;

export function buildTranslateMessages(params: {
  text: string;
  targetLanguage: string;
  tone: TranslationTone;
  pageTitle?: string;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const toneHint =
    params.tone === 'faithful'
      ? 'Traduction fidèle, précise et proche de la structure source.'
      : params.tone === 'simplified'
      ? 'Style clair, direct et accessible sans jargon.'
      : 'Traduction fluide, idiomatique et naturelle.';

  const systemParts = [
    \`Tu es un traducteur éditorial expert. Traduis intégralement le texte vers : \${params.targetLanguage}.\`,
    toneHint,
    'Conserve la structure en paragraphes et listes Markdown. N’ajoute aucun préambule.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(\`Instructions utilisateur : \${params.customSystemPrompt.trim()}\`);
  }

  return [
    { role: 'system', content: systemParts.join('\\n') },
    {
      role: 'user',
      content: params.pageTitle
        ? \`Titre : \${params.pageTitle}\\n\\n\${params.text}\`
        : params.text,
    },
  ];
}

export function createDomBatches<T extends { text: string }>(
  items: T[],
  maxChars = 1800,
  maxBlocks = 6
): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let charCount = 0;

  for (const item of items) {
    const len = item.text.length;
    if (current.length > 0 && (current.length >= maxBlocks || charCount + len > maxChars)) {
      batches.push(current);
      current = [];
      charCount = 0;
    }
    current.push(item);
    charCount += len;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

export function buildBatchDomTranslateMessages(params: {
  blocks: DomBlockItem[];
  targetLanguage: string;
  tone: TranslationTone;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const toneHint =
    params.tone === 'faithful'
      ? 'Traduction fidèle et précise.'
      : params.tone === 'simplified'
      ? 'Traduction claire, simple et directe.'
      : 'Traduction fluide et naturelle.';

  const systemParts = [
    \`Traduis chaque bloc délimité par [[[B0]]], [[[B1]]], etc. vers : \${params.targetLanguage}. \${toneHint}\`,
    'RÈGLE STRICTE : conserve exactement les marqueurs [[[B0]]], [[[B1]]], etc. dans le même ordre, sans texte avant ni après, et sans fusionner les blocs.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(\`Instructions utilisateur : \${params.customSystemPrompt.trim()}\`);
  }

  const userPayload = params.blocks.map((b, idx) => \`[[[B\${idx}]]]\\n\${b.text}\`).join('\\n\\n');

  return [
    { role: 'system', content: systemParts.join('\\n') },
    { role: 'user', content: userPayload },
  ];
}

export function parseBatchDomResponse(rawText: string, expectedCount: number): Array<string | null> {
  const results: Array<string | null> = Array.from({ length: expectedCount }, () => null);
  const regex = /\\[\\[\\[B(\\d+)\\]\\]\\]/g;
  const matches: Array<{ index: number; start: number; contentStart: number }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(rawText)) !== null) {
    matches.push({
      index: Number.parseInt(m[1], 10),
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    if (current.index < 0 || current.index >= expectedCount) continue;
    const end = i + 1 < matches.length ? matches[i + 1].start : rawText.length;
    const text = rawText.slice(current.contentStart, end).trim();
    if (text) results[current.index] = text;
  }

  return results;
}

export function buildSummarizeMessages(params: {
  text: string;
  title: string;
  url: string;
  format: SummaryFormat;
  length: SummaryLength;
  outputLanguage: string;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const formatHint =
    params.format === 'bullets'
      ? 'Points clés hiérarchisés en Markdown.'
      : params.format === 'outline'
      ? 'Plan structuré avec titres et sous-points.'
      : 'Résumé exécutif en prose suivi de 3 enseignements majeurs.';

  const lengthHint =
    params.length === 'concise'
      ? 'Très synthétique (100 à 150 mots).'
      : params.length === 'detailed'
      ? 'Approfondi (350 à 500 mots).'
      : 'Longueur équilibrée (200 à 280 mots).';

  const systemParts = [
    \`Tu es un assistant de lecture éditorial. Résume la page web en \${params.outputLanguage}.\`,
    formatHint,
    lengthHint,
    'Base-toi uniquement sur le texte fourni.',
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(\`Instructions utilisateur : \${params.customSystemPrompt.trim()}\`);
  }

  return [
    { role: 'system', content: systemParts.join('\\n') },
    { role: 'user', content: \`Source : \${params.title} (\${params.url})\\n\\n\${params.text}\` },
  ];
}

export function buildQaMessages(params: {
  contextText: string;
  title: string;
  url: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  question: string;
  customSystemPrompt?: string;
}): PromptMessage[] {
  const systemParts = [
    'Réponds aux questions de l’utilisateur à partir du contenu de la page web ci-dessous, dans la même langue que la question.',
    \`--- PAGE ---\\nTitre : \${params.title}\\nURL : \${params.url}\\n\\n\${params.contextText.slice(0, 18000)}\\n--- FIN ---\`,
  ];

  if (params.customSystemPrompt?.trim()) {
    systemParts.push(\`Instructions utilisateur : \${params.customSystemPrompt.trim()}\`);
  }

  const messages: PromptMessage[] = [{ role: 'system', content: systemParts.join('\\n\\n') }];
  for (const h of params.history.slice(-8)) {
    messages.push({ role: h.role, content: h.content });
  }
  messages.push({ role: 'user', content: params.question });
  return messages;
}
`,
  },
  {
    path: 'utils/aiClient.ts',
    language: 'ts',
    description:
      'Client streaming natif Ollama (/api/chat) et API compatibles OpenAI (/v1/chat/completions) avec support des profils.',
    content: `import type { PromptMessage } from './prompts';
import type { AIProviderType, LectoraSettings } from './types';

function trimTrailingSlash(url: string): string {
  return url.replace(/\\/+$/, '');
}

export interface ConnectionTestResult {
  ok: boolean;
  models: string[];
  message: string;
}

export async function testAndFetchModels(params: {
  provider: AIProviderType;
  baseUrl: string;
  apiKey?: string;
}): Promise<ConnectionTestResult> {
  const base = trimTrailingSlash(params.baseUrl);
  if (params.provider === 'ollama') {
    const res = await fetch(\`\${base}/api/tags\`);
    if (!res.ok) throw new Error(\`Ollama a répondu HTTP \${res.status}\`);
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    const models = (data.models ?? []).map((m) => m.name).filter(Boolean);
    return {
      ok: true,
      models,
      message: models.length
        ? \`\${models.length} modèle(s) Ollama détecté(s).\`
        : 'Ollama connecté (aucun modèle téléchargé).',
    };
  }

  const headers: Record<string, string> = {};
  if (params.apiKey?.trim()) headers.Authorization = \`Bearer \${params.apiKey.trim()}\`;
  const res = await fetch(\`\${base}/models\`, { headers });
  if (!res.ok) throw new Error(\`L’API a répondu HTTP \${res.status}\`);
  const data = (await res.json()) as { data?: Array<{ id: string }> };
  const models = (data.data ?? []).map((m) => m.id).filter(Boolean);
  return {
    ok: true,
    models,
    message: models.length
      ? \`Connexion réussie (\${models.length} modèles disponibles).\`
      : 'Endpoint joignable.',
  };
}

export async function streamChatCompletion(params: {
  settings: LectoraSettings;
  messages: PromptMessage[];
  onToken: (fullText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const { settings, messages, onToken, signal } = params;
  const activeProfile =
    settings.profiles.find((p) => p.id === settings.activeProfileId) ?? settings.profiles[0];
  const provider = activeProfile?.provider ?? settings.activeProvider;

  if (provider === 'ollama') {
    const base = trimTrailingSlash(activeProfile?.baseUrl || settings.ollamaBaseUrl);
    const model = activeProfile?.model || settings.ollamaModel;
    const response = await fetch(\`\${base}/api/chat\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        options: { temperature: settings.temperature },
      }),
      signal,
    });
    if (!response.ok || !response.body) {
      throw new Error(\`Erreur Ollama (\${response.status}). Vérifiez OLLAMA_ORIGINS et le modèle.\`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line) as { message?: { content?: string }; error?: string };
          if (parsed.error) throw new Error(parsed.error);
          if (parsed.message?.content) {
            accumulated += parsed.message.content;
            onToken(accumulated);
          }
        } catch (err) {
          if (err instanceof Error && err.message) throw err;
        }
      }
    }
    return accumulated;
  }

  const base = trimTrailingSlash(activeProfile?.baseUrl || settings.openAiBaseUrl);
  const apiKey = (activeProfile?.apiKey ?? settings.openAiApiKey).trim();
  const model = activeProfile?.model || settings.openAiModel;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = \`Bearer \${apiKey}\`;

  const response = await fetch(\`\${base}/chat/completions\`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: settings.temperature,
      stream: true,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => '');
    throw new Error(errText || \`Erreur API (\${response.status}).\`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
          error?: { message?: string };
        };
        if (parsed.error?.message) throw new Error(parsed.error.message);
        const delta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
        if (delta) {
          accumulated += delta;
          onToken(accumulated);
        }
      } catch (err) {
        if (err instanceof Error && err.message) throw err;
      }
    }
  }
  return accumulated;
}
`,
  },
  {
    path: 'utils/pageDom.ts',
    language: 'ts',
    description:
      'Injection à la demande via browser.scripting.executeScript (sans permission <all_urls> permanente) pour lire le texte, traduire le DOM en place et restaurer l’original.',
    content: `import type { DomBlockItem, ExtractedPage } from './types';

export async function getActiveTabId(): Promise<number> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('Aucun onglet web actif détecté.');
  }
  return tab.id;
}

export async function extractActiveTabPage(): Promise<ExtractedPage> {
  const tabId = await getActiveTabId();
  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: (): ExtractedPage => {
      const selection = window.getSelection()?.toString().trim() ?? '';
      const root =
        document.querySelector('article') ||
        document.querySelector('main') ||
        document.body;
      const clone = root.cloneNode(true) as HTMLElement;
      clone
        .querySelectorAll('script, style, nav, footer, aside, noscript, svg')
        .forEach((el) => el.remove());

      const rawText = (clone.innerText || clone.textContent || '')
        .replace(/\\n{3,}/g, '\\n\\n')
        .trim();
      const content = rawText.slice(0, 24000);
      const wordCount = content ? content.split(/\\s+/).length : 0;

      return {
        title: document.title || location.hostname,
        url: location.href,
        domain: location.hostname,
        selection,
        content,
        wordCount,
      };
    },
  });

  const payload = results[0]?.result;
  if (!payload) {
    throw new Error('Impossible d’extraire le contenu de cet onglet (page protégée).');
  }
  return payload;
}

export async function collectActiveTabDomBlocks(tabId: number): Promise<DomBlockItem[]> {
  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: (): DomBlockItem[] => {
      const root =
        document.querySelector('article') ||
        document.querySelector('main') ||
        document.body;

      const candidates = Array.from(
        root.querySelectorAll<HTMLElement>(
          'h1, h2, h3, h4, p, li, blockquote, td, th, figcaption, caption, dt, dd'
        )
      );

      const blocks: DomBlockItem[] = [];
      for (const el of candidates) {
        if (el.closest('nav, footer, aside, script, style, code, pre, noscript, [data-lectora-skip]')) {
          continue;
        }
        const hasChildBlock = el.querySelector(
          'p, h1, h2, h3, h4, li, blockquote, ul, ol, pre, table'
        );
        if (hasChildBlock) continue;

        const original = el.dataset.lectoraOrigText ?? (el.innerText || '').trim();
        if (original.length < 3) continue;

        if (!el.dataset.lectoraOrigText) {
          el.dataset.lectoraOrigText = el.textContent ?? original;
        }
        const index = blocks.length;
        el.dataset.lectoraId = String(index);
        blocks.push({ index, text: original });

        if (blocks.length >= 140) break;
      }
      return blocks;
    },
  });

  return results[0]?.result ?? [];
}

export async function applyActiveTabDomBlocks(
  tabId: number,
  updates: Array<{ index: number; text: string }>
): Promise<void> {
  await browser.scripting.executeScript({
    target: { tabId },
    args: [updates],
    func: (items: Array<{ index: number; text: string }>) => {
      for (const item of items) {
        const el = document.querySelector<HTMLElement>(\`[data-lectora-id="\${item.index}"]\`);
        if (el && item.text.trim()) {
          el.textContent = item.text.trim();
        }
      }
    },
  });
}

export async function restoreActiveTabDomOriginal(tabId: number): Promise<number> {
  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: (): number => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-lectora-orig-text]');
      let restored = 0;
      nodes.forEach((el) => {
        if (el.dataset.lectoraOrigText !== undefined) {
          el.textContent = el.dataset.lectoraOrigText;
          delete el.dataset.lectoraOrigText;
          delete el.dataset.lectoraId;
          restored += 1;
        }
      });
      return restored;
    },
  });
  return results[0]?.result ?? 0;
}
`,
  },
  {
    path: 'PRIVACY.md',
    language: 'md',
    description: 'Politique de confidentialité claire pour soumission Chrome Web Store et Firefox Add-ons.',
    content: `# Politique de confidentialité — Lectora

Dernière mise à jour : 2026

## 1. Aucune collecte ni télémétrie
Lectora ne collecte, ne vend et ne transmet aucune donnée analytique, historique de navigation ou télémétrie à des serveurs tiers gérés par l’auteur de l’extension.

## 2. Stockage local uniquement
Vos profils IA, préférences (langue cible, thème, mode de traduction), clés API et l’historique local sont enregistrés exclusivement dans votre navigateur via \`browser.storage.local\`.

## 3. Traitement du contenu des pages
Le texte d’une page web ou d’une sélection n’est lu qu’à la demande explicite de l’utilisateur (clic sur le panneau latéral, menu contextuel ou raccourci clavier), via les permissions \`activeTab\` et \`scripting\`.
Il est envoyé directement à l’endpoint IA que vous avez configuré :
- **Ollama local** (\`http://localhost:11434\`) : 100 % hors-ligne sur votre machine ;
- **API compatible OpenAI** (OpenAI, Groq, Mistral, OpenRouter, etc.) : uniquement vers le fournisseur explicitement sélectionné et autorisé par l’utilisateur.

## 4. Permissions demandées
- \`storage\` : mémoriser vos profils, préférences et historique local ;
- \`activeTab\` & \`scripting\` : extraire la page active ou traduire son DOM uniquement lorsque vous déclenchez une action ;
- \`contextMenus\` : proposer les actions rapides au clic droit ;
- \`sidePanel\` (Chrome) : afficher l’interface latérale persistante.
`,
  },
  {
    path: 'README.md',
    language: 'md',
    description: 'Guide d’installation, raccourcis clavier, compilation Chrome/Firefox et publication Store.',
    content: `# Lectora — Extension WXT (Chrome & Firefox)

Extension de lecture IA propulsée par **WXT** pour traduire (dans le panneau latéral ou directement dans le HTML de la page, en français par défaut), résumer et interroger vos pages web avec **Ollama local** ou toute **API compatible OpenAI**.

## Raccourcis clavier intégrés
- \`Alt + L\` : Ouvrir le panneau latéral Lectora
- \`Alt + T\` : Traduire directement le HTML de la page active
- \`Alt + S\` : Résumer la page active

## Commandes de développement & d’empaquetage

\`\`\`bash
npm install
npm run dev           # Lance Chrome avec rechargement à chaud WXT
npm run dev:firefox   # Lance Firefox avec rechargement à chaud WXT
npm run build         # Compile l’extension Chrome dans .output/chrome-mv3
npm run build:firefox # Compile l’extension Firefox dans .output/firefox-mv2
npm run zip           # Empaquette le .zip prêt pour le Chrome Web Store
npm run zip:firefox   # Empaquette le .zip prêt pour Firefox Add-ons
\`\`\`

## Autoriser Ollama local depuis Chrome et Firefox

Démarrez Ollama avec la variable d’environnement suivante :
\`\`\`bash
OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*,*" ollama serve
\`\`\`

## Publication Chrome Web Store
1. Exécutez \`npm run zip\` pour générer l’archive dans \`.output/\`.
2. Connectez-vous au [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Téléversez l’archive \`.zip\`, joignez le contenu de \`PRIVACY.md\` et déclarez l’usage minimal (\`activeTab\`, \`scripting\`, \`storage\`, \`contextMenus\`, \`sidePanel\`).
`,
  },
];
