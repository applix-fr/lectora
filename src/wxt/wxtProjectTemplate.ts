import JSZip from 'jszip';

export interface WxtFileEntry {
  path: string;
  language: 'ts' | 'tsx' | 'json' | 'html' | 'css' | 'md';
  description: string;
  content: string;
}

export const WXT_PROJECT_FILES: WxtFileEntry[] = [
  {
    path: 'package.json',
    language: 'json',
    description: 'Dépendances WXT, React 19, Tailwind v4 et scripts Chrome + Firefox.',
    content: `{
  "name": "lectora-wxt-extension",
  "version": "1.0.0",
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
    description: 'Manifeste dynamique WXT pour Chrome (sidePanel) et Firefox (sidebar_action) + page d’options en onglet persistant.',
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
        'Traduisez, résumez et interrogez vos pages web avec Ollama local ou toute API compatible OpenAI.',
      version: '1.0.0',
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      host_permissions: [
        'http://localhost/*',
        'http://127.0.0.1/*',
        'https://*/*',
        'http://*/*',
      ],
      action: {
        default_title: 'Ouvrir Lectora',
      },
    };

    if (browser === 'firefox') {
      return {
        ...shared,
        permissions: ['storage', 'activeTab', 'contextMenus'],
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
      permissions: ['storage', 'activeTab', 'contextMenus', 'sidePanel'],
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
    description: 'Service worker gérant les menus contextuels, le panneau latéral Chrome/Firefox et l’ouverture de l’onglet Options.',
    content: `export default defineBackground(() => {
  const MENU_IDS = {
    TRANSLATE_SELECTION: 'lectora-translate-selection',
    SUMMARIZE_SELECTION: 'lectora-summarize-selection',
    QA_SELECTION: 'lectora-qa-selection',
    SUMMARIZE_PAGE: 'lectora-summarize-page',
    OPEN_OPTIONS: 'lectora-open-options',
  } as const;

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

  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      browser.contextMenus.create({
        id: MENU_IDS.TRANSLATE_SELECTION,
        title: 'Lectora : Traduire la sélection',
        contexts: ['selection'],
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
        title: 'Lectora : Options IA (onglet persistant)',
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

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === MENU_IDS.OPEN_OPTIONS) {
      await browser.runtime.openOptionsPage();
      return;
    }

    const actionMap: Record<string, { action: 'translate' | 'summarize' | 'qa'; scope: 'selection' | 'page' }> = {
      [MENU_IDS.TRANSLATE_SELECTION]: { action: 'translate', scope: 'selection' },
      [MENU_IDS.SUMMARIZE_SELECTION]: { action: 'summarize', scope: 'selection' },
      [MENU_IDS.QA_SELECTION]: { action: 'qa', scope: 'selection' },
      [MENU_IDS.SUMMARIZE_PAGE]: { action: 'summarize', scope: 'page' },
    };

    const mapped = actionMap[String(info.menuItemId)];
    if (!mapped) return;

    await browser.storage.local.set({
      'lectora.pendingAction': {
        action: mapped.action,
        scope: mapped.scope,
        selectionText: info.selectionText ?? '',
        timestamp: Date.now(),
      },
    });

    await openNativeSidebar(tab);
  });

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === 'OPEN_OPTIONS_PAGE') {
      void browser.runtime.openOptionsPage();
    }
  });
});
`,
  },
  {
    path: 'entrypoints/content.ts',
    language: 'ts',
    description: 'Script de contenu nettoyant le DOM pour isoler le corps d’article et la sélection utilisateur.',
    content: `export interface ExtractedPagePayload {
  title: string;
  url: string;
  domain: string;
  content: string;
  selection: string;
  wordCount: number;
}

function extractReadablePage(): ExtractedPagePayload {
  const selection = window.getSelection()?.toString().trim() ?? '';
  const root =
    document.querySelector('article') ??
    document.querySelector('main') ??
    document.body;

  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('script, style, noscript, svg, nav, footer, header, aside, iframe')
    .forEach((el) => el.remove());

  const rawText = (clone.innerText || clone.textContent || '')
    .replace(/[ \\t]+/g, ' ')
    .replace(/\\n{3,}/g, '\\n\\n')
    .trim();

  const content = rawText.slice(0, 24000);
  const wordCount = content ? content.split(/\\s+/).length : 0;

  return {
    title: document.title || window.location.hostname,
    url: window.location.href,
    domain: window.location.hostname,
    content,
    selection,
    wordCount,
  };
}

export interface DomBlock {
  id: string;
  text: string;
}

function collectDomBlocks(): DomBlock[] {
  const root =
    document.querySelector('article') ??
    document.querySelector('main') ??
    document.body;

  const candidates = root.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, figcaption');
  const blocks: DomBlock[] = [];
  let counter = 0;

  candidates.forEach((el) => {
    if (el.closest('nav, footer, header, aside, script, style, code, pre')) return;
    if (el.querySelector('p, h1, h2, h3, h4, blockquote')) return;
    const raw = (el.textContent ?? '').trim();
    if (raw.length < 3) return;

    const id = el.getAttribute('data-lectora-id') || \`lectora-\${counter++}\`;
    el.setAttribute('data-lectora-id', id);
    if (!el.hasAttribute('data-lectora-original')) {
      el.setAttribute('data-lectora-original', raw);
    }
    blocks.push({ id, text: el.getAttribute('data-lectora-original') || raw });
  });

  return blocks.slice(0, 60);
}

function applyDomBlock(id: string, translatedText: string): boolean {
  const el = document.querySelector(\`[data-lectora-id="\${id}"]\`);
  if (!el) return false;
  el.textContent = translatedText;
  return true;
}

function restoreDomOriginal(): number {
  let restored = 0;
  document.querySelectorAll('[data-lectora-original]').forEach((el) => {
    const orig = el.getAttribute('data-lectora-original');
    if (orig !== null) {
      el.textContent = orig;
      restored += 1;
    }
  });
  return restored;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'EXTRACT_PAGE_CONTEXT') {
        sendResponse(extractReadablePage());
      } else if (message?.type === 'COLLECT_DOM_BLOCKS') {
        sendResponse({ blocks: collectDomBlocks() });
      } else if (message?.type === 'APPLY_DOM_BLOCK') {
        sendResponse({ ok: applyDomBlock(message.id, message.text) });
      } else if (message?.type === 'RESTORE_DOM_ORIGINAL') {
        sendResponse({ restored: restoreDomOriginal() });
      }
      return false;
    });
  },
});
`,
  },
  {
    path: 'utils/types.ts',
    language: 'ts',
    description: 'Types partagés entre le panneau latéral et la page d’options.',
    content: `export type AIProviderType = 'ollama' | 'openai-compatible';
export type ThemeMode = 'light' | 'dark';
export type SidePanelTab = 'translate' | 'summarize' | 'qa';
export type TranslationTone = 'faithful' | 'natural' | 'simplified';
export type TranslationMode = 'sidepanel' | 'inline-dom';
export type SummaryFormat = 'bullets' | 'executive' | 'outline';
export type SummaryLength = 'concise' | 'balanced' | 'detailed';

export interface LectoraSettings {
  activeProvider: AIProviderType;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openAiBaseUrl: string;
  openAiApiKey: string;
  openAiModel: string;
  temperature: number;
  defaultTargetLanguage: string;
  defaultTranslationMode: TranslationMode;
  customSystemPrompt: string;
  theme: ThemeMode;
}

export interface PageContext {
  title: string;
  url: string;
  domain: string;
  content: string;
  selection: string;
  wordCount: number;
}
`,
  },
  {
    path: 'utils/storage.ts',
    language: 'ts',
    description: 'Stockage persistant via browser.storage.local (Chrome & Firefox).',
    content: `import type { LectoraSettings } from './types';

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
`,
  },
  {
    path: 'utils/prompts.ts',
    language: 'ts',
    description: 'Prompts système pour traduction, résumé structuré et Q&A.',
    content: `import type { SummaryFormat, SummaryLength, TranslationTone } from './types';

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
  const toneGuide =
    params.tone === 'faithful'
      ? 'Traduction fidèle à la structure et au vocabulaire technique.'
      : params.tone === 'simplified'
      ? 'Traduction claire, directe et accessible.'
      : 'Traduction fluide, naturelle et idiomatique.';

  const system = [
    \`Traduis intégralement le contenu en \${params.targetLanguage}. \${toneGuide}\`,
    'Conserve les paragraphes et listes Markdown sans préambule superflu.',
    params.customSystemPrompt?.trim() || '',
  ]
    .filter(Boolean)
    .join('\\n');

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: params.pageTitle ? \`\${params.pageTitle}\\n\\n\${params.text}\` : params.text,
    },
  ];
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
  const formatGuide =
    params.format === 'bullets'
      ? 'Points clés hiérarchisés en puces Markdown.'
      : params.format === 'outline'
      ? 'Plan structuré avec titres et sous-points.'
      : 'Résumé exécutif suivi des 3 points essentiels.';

  const lengthGuide =
    params.length === 'concise'
      ? 'Environ 120 mots.'
      : params.length === 'detailed'
      ? 'Environ 400 mots.'
      : 'Environ 230 mots.';

  const system = [
    \`Résume la page web en \${params.outputLanguage}. \${formatGuide} \${lengthGuide}\`,
    'Appuie-toi uniquement sur le contenu fourni.',
    params.customSystemPrompt?.trim() || '',
  ]
    .filter(Boolean)
    .join('\\n');

  return [
    { role: 'system', content: system },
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
  const system = [
    'Réponds aux questions en te basant sur le document actif ci-dessous, dans la langue de la question.',
    \`Titre : \${params.title} (\${params.url})\\n\\n\${params.contextText.slice(0, 18000)}\`,
    params.customSystemPrompt?.trim() || '',
  ]
    .filter(Boolean)
    .join('\\n\\n');

  return [
    { role: 'system', content: system },
    ...params.history.slice(-8),
    { role: 'user', content: params.question },
  ];
}
`,
  },
  {
    path: 'utils/aiClient.ts',
    language: 'ts',
    description: 'Client streaming direct pour Ollama (/api/chat, /api/tags) et OpenAI-compatible (/v1/chat/completions, /v1/models).',
    content: `import type { AIProviderType, LectoraSettings } from './types';
import type { PromptMessage } from './prompts';

function openAiEndpoint(baseUrl: string, resource: 'models' | 'chat/completions'): string {
  const clean = baseUrl.trim().replace(/\\/+$/, '');
  return /\\/v\\d+$/.test(clean) ? \`\${clean}/\${resource}\` : \`\${clean}/v1/\${resource}\`;
}

function ollamaEndpoint(baseUrl: string, resource: 'tags' | 'chat'): string {
  const clean = baseUrl.trim().replace(/\\/+$/, '').replace(/\\/v1$/, '');
  return \`\${clean}/api/\${resource}\`;
}

export async function fetchModels(params: {
  provider: AIProviderType;
  baseUrl: string;
  apiKey?: string;
}): Promise<string[]> {
  const url =
    params.provider === 'ollama'
      ? ollamaEndpoint(params.baseUrl, 'tags')
      : openAiEndpoint(params.baseUrl, 'models');

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (params.apiKey?.trim()) headers.Authorization = \`Bearer \${params.apiKey.trim()}\`;

  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
  const data = (await res.json()) as {
    models?: Array<{ name?: string; model?: string }>;
    data?: Array<{ id?: string }>;
  };

  const items =
    params.provider === 'ollama'
      ? (data.models ?? []).map((m) => m.name || m.model || '').filter(Boolean)
      : (data.data ?? []).map((m) => m.id || '').filter(Boolean);

  return Array.from(new Set(items)).sort();
}

export async function streamCompletion(params: {
  settings: LectoraSettings;
  messages: PromptMessage[];
  signal: AbortSignal;
  onToken: (text: string) => void;
}): Promise<string> {
  const isOllama = params.settings.activeProvider === 'ollama';
  const baseUrl = isOllama ? params.settings.ollamaBaseUrl : params.settings.openAiBaseUrl;
  const model = isOllama ? params.settings.ollamaModel : params.settings.openAiModel;
  const endpoint = isOllama
    ? ollamaEndpoint(baseUrl, 'chat')
    : openAiEndpoint(baseUrl, 'chat/completions');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!isOllama && params.settings.openAiApiKey.trim()) {
    headers.Authorization = \`Bearer \${params.settings.openAiApiKey.trim()}\`;
  }

  const body = isOllama
    ? { model, messages: params.messages, stream: true, options: { temperature: params.settings.temperature } }
    : { model, messages: params.messages, stream: true, temperature: params.settings.temperature };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify(body),
  });

  if (!response.ok || !response.body) {
    throw new Error(\`Erreur fournisseur HTTP \${response.status}\`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\\n');
    buffer = lines.pop() ?? '';

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (isOllama) {
        try {
          const parsed = JSON.parse(line) as { message?: { content?: string } };
          if (parsed.message?.content) {
            accumulated += parsed.message.content;
            params.onToken(accumulated);
          }
        } catch {
          // ignore partial JSON
        }
      } else if (line.startsWith('data:')) {
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            accumulated += delta;
            params.onToken(accumulated);
          }
        } catch {
          // ignore partial SSE
        }
      }
    }
  }
  return accumulated;
}
`,
  },
  {
    path: 'entrypoints/sidepanel/index.html',
    language: 'html',
    description: 'Point d’entrée HTML du panneau latéral (Chrome Side Panel & Firefox Sidebar).',
    content: `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Lectora — Panneau latéral</title>
  </head>
  <body class="bg-[#FAFAF9] text-[#111827] dark:bg-[#0B0F17] dark:text-[#F3F4F6]">
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
`,
  },
  {
    path: 'entrypoints/sidepanel/style.css',
    language: 'css',
    description: 'Feuille Tailwind v4 du panneau latéral avec gestion du thème clair/sombre.',
    content: `@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));
`,
  },
  {
    path: 'entrypoints/sidepanel/main.tsx',
    language: 'tsx',
    description: 'Point de montage React du panneau latéral.',
    content: `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,
  },
  {
    path: 'entrypoints/sidepanel/App.tsx',
    language: 'tsx',
    description: 'Interface complète du panneau latéral connectée à l’onglet actif, aux menus contextuels et à l’onglet d’options.',
    content: `import React, { useEffect, useRef, useState } from 'react';
import {
  Languages,
  ListChecks,
  MessageSquare,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Square,
  Sun,
} from 'lucide-react';
import { streamCompletion } from '../../utils/aiClient';
import {
  TARGET_LANGUAGES,
  buildQaMessages,
  buildSummarizeMessages,
  buildTranslateMessages,
} from '../../utils/prompts';
import { DEFAULT_SETTINGS, loadExtensionSettings, saveExtensionSettings } from '../../utils/storage';
import type {
  LectoraSettings,
  PageContext,
  SidePanelTab,
  TranslationMode,
} from '../../utils/types';

export default function SidePanelApp() {
  const [settings, setSettings] = useState<LectoraSettings>(DEFAULT_SETTINGS);
  const [tab, setTab] = useState<SidePanelTab>('translate');
  const [page, setPage] = useState<PageContext>({
    title: 'Page active',
    url: '',
    domain: '',
    content: '',
    selection: '',
    wordCount: 0,
  });
  const [targetLang, setTargetLang] = useState('Français');
  const [translationMode, setTranslationMode] = useState<TranslationMode>('sidepanel');
  const [domTranslated, setDomTranslated] = useState(false);
  const [domProgress, setDomProgress] = useState('');
  const [output, setOutput] = useState('');
  const [qaInput, setQaInput] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const captureActiveTab = async () => {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!activeTab?.id) return null;
    try {
      const data = (await browser.tabs.sendMessage(activeTab.id, {
        type: 'EXTRACT_PAGE_CONTEXT',
      })) as PageContext | undefined;
      if (data) {
        setPage(data);
        return data;
      }
    } catch {
      setError('Rechargez la page web pour activer l’extraction du contenu.');
    }
    return null;
  };

  useEffect(() => {
    void loadExtensionSettings().then((loaded) => {
      setSettings(loaded);
      setTargetLang(loaded.defaultTargetLanguage);
      setTranslationMode(loaded.defaultTranslationMode);
      document.documentElement.classList.toggle('dark', loaded.theme === 'dark');
    });

    void captureActiveTab();

    const onStorageChange = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes['lectora.settings.v1']?.newValue) {
        const next = { ...DEFAULT_SETTINGS, ...changes['lectora.settings.v1'].newValue } as LectoraSettings;
        setSettings(next);
        setTargetLang(next.defaultTargetLanguage);
        setTranslationMode(next.defaultTranslationMode);
        document.documentElement.classList.toggle('dark', next.theme === 'dark');
      }
      if (changes['lectora.pendingAction']?.newValue) {
        const pending = changes['lectora.pendingAction'].newValue as {
          action: SidePanelTab;
          selectionText?: string;
        };
        setTab(pending.action);
        if (pending.selectionText) {
          setPage((prev) => ({ ...prev, selection: pending.selectionText ?? '' }));
        }
      }
    };

    browser.storage.onChanged.addListener(onStorageChange);
    return () => browser.storage.onChanged.removeListener(onStorageChange);
  }, []);

  const toggleTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    const next = { ...settings, theme: nextTheme } as LectoraSettings;
    setSettings(next);
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    await saveExtensionSettings(next);
  };

  const restoreDomOriginal = async () => {
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (activeTab?.id) {
      await browser.tabs.sendMessage(activeTab.id, { type: 'RESTORE_DOM_ORIGINAL' }).catch(() => {});
    }
    setDomTranslated(false);
    setDomProgress('');
  };

  const runAction = async (mode: 'translate' | 'summarize') => {
    abortRef.current?.abort();
    setError(null);
    const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
    const current = (await captureActiveTab()) ?? page;

    if (mode === 'translate' && translationMode === 'inline-dom' && activeTab?.id) {
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      try {
        const collected = (await browser.tabs.sendMessage(activeTab.id, {
          type: 'COLLECT_DOM_BLOCKS',
        })) as { blocks?: Array<{ id: string; text: string }> };

        const blocks = collected?.blocks ?? [];
        if (blocks.length === 0) {
          setError('Aucun bloc textuel remplaçable détecté sur cette page.');
          return;
        }

        setDomTranslated(true);
        for (let i = 0; i < blocks.length; i++) {
          if (controller.signal.aborted) break;
          setDomProgress(\`\${i + 1} / \${blocks.length} blocs traduits dans la page\`);
          const translated = await streamCompletion({
            settings,
            messages: buildTranslateMessages({
              text: blocks[i].text,
              targetLanguage: targetLang,
              tone: 'natural',
              customSystemPrompt: settings.customSystemPrompt,
            }),
            signal: controller.signal,
            onToken: (partial) => {
              void browser.tabs.sendMessage(activeTab.id!, {
                type: 'APPLY_DOM_BLOCK',
                id: blocks[i].id,
                text: partial,
              });
            },
          });
          await browser.tabs.sendMessage(activeTab.id, {
            type: 'APPLY_DOM_BLOCK',
            id: blocks[i].id,
            text: translated.trim() || blocks[i].text,
          });
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Erreur fournisseur IA.');
        }
      } finally {
        setIsStreaming(false);
      }
      return;
    }

    const text = current.selection.trim() || current.content;
    if (!text) {
      setError('Aucun texte détecté sur cet onglet.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setOutput('');

    try {
      const messages =
        mode === 'translate'
          ? buildTranslateMessages({
              text,
              targetLanguage: targetLang,
              tone: 'natural',
              pageTitle: current.title,
              customSystemPrompt: settings.customSystemPrompt,
            })
          : buildSummarizeMessages({
              text,
              title: current.title,
              url: current.url,
              format: 'bullets',
              length: 'balanced',
              outputLanguage: targetLang,
              customSystemPrompt: settings.customSystemPrompt,
            });

      await streamCompletion({
        settings,
        messages,
        signal: controller.signal,
        onToken: setOutput,
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Erreur fournisseur IA.');
      }
    } finally {
      setIsStreaming(false);
    }
  };

  const sendQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = qaInput.trim();
    if (!q || isStreaming) return;
    setQaInput('');
    setError(null);

    const current = (await captureActiveTab()) ?? page;
    const contextText = current.selection.trim() || current.content;
    const nextHistory = [...qaHistory, { role: 'user' as const, content: q }];
    setQaHistory([...nextHistory, { role: 'assistant', content: '' }]);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      await streamCompletion({
        settings,
        messages: buildQaMessages({
          contextText,
          title: current.title,
          url: current.url,
          history: qaHistory,
          question: q,
          customSystemPrompt: settings.customSystemPrompt,
        }),
        signal: controller.signal,
        onToken: (text) => {
          setQaHistory([...nextHistory, { role: 'assistant', content: text }]);
        },
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Erreur lors de la réponse.');
      }
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-[#FAFAF9] text-zinc-900 dark:bg-[#0B0F17] dark:text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
        <div className="min-w-0">
          <p className="text-sm font-semibold">Lectora</p>
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {page.domain || 'Onglet actif'} · {page.wordCount} mots
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void captureActiveTab()}
            title="Actualiser la page"
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            title="Thème clair/sombre"
            className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {settings.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void browser.runtime.openOptionsPage()}
            className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Options</span>
          </button>
        </div>
      </header>

      <nav className="grid grid-cols-3 gap-1 border-b border-zinc-200 p-1.5 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setTab('translate')}
          className={\`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium \${
            tab === 'translate' ? 'bg-white shadow-xs dark:bg-zinc-800' : 'text-zinc-500'
          }\`}
        >
          <Languages className="h-3.5 w-3.5" />
          <span>Traduire</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('summarize')}
          className={\`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium \${
            tab === 'summarize' ? 'bg-white shadow-xs dark:bg-zinc-800' : 'text-zinc-500'
          }\`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Résumer</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('qa')}
          className={\`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium \${
            tab === 'qa' ? 'bg-white shadow-xs dark:bg-zinc-800' : 'text-zinc-500'
          }\`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Questions</span>
        </button>
      </nav>

      {error && (
        <div className="mx-3 mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      <main className="flex-1 overflow-y-auto p-3.5">
        {(tab === 'translate' || tab === 'summarize') && (
          <div className="flex flex-col gap-3">
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            >
              {TARGET_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>

            {tab === 'translate' && (
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setTranslationMode('sidepanel')}
                  className={\`rounded-md py-1.5 text-[11px] font-medium \${
                    translationMode === 'sidepanel'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-500'
                  }\`}
                >
                  Dans le panneau
                </button>
                <button
                  type="button"
                  onClick={() => setTranslationMode('inline-dom')}
                  className={\`rounded-md py-1.5 text-[11px] font-medium \${
                    translationMode === 'inline-dom'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-500'
                  }\`}
                >
                  Remplacer HTML
                </button>
              </div>
            )}

            <div className="flex gap-2">
              {isStreaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 py-2 text-xs font-semibold text-white"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Arrêter</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runAction(tab)}
                  className="flex-1 rounded-lg bg-blue-700 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  {tab === 'translate'
                    ? translationMode === 'inline-dom'
                      ? 'Traduire dans la page'
                      : 'Traduire'
                    : 'Résumer'}
                </button>
              )}

              {tab === 'translate' && domTranslated && !isStreaming && (
                <button
                  type="button"
                  onClick={() => void restoreDomOriginal()}
                  className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium dark:border-zinc-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Original</span>
                </button>
              )}
            </div>

            {tab === 'translate' && translationMode === 'inline-dom' ? (
              <div className="rounded-lg border border-zinc-200 bg-white p-3 text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-900">
                {domProgress || 'Le texte HTML de la page sera remplacé directement sur place.'}
              </div>
            ) : (
              <div className="whitespace-pre-wrap rounded-lg border border-zinc-200 bg-white p-3 text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-900">
                {output || 'Le résultat apparaîtra ici en temps réel.'}
              </div>
            )}
          </div>
        )}

        {tab === 'qa' && (
          <div className="flex h-full flex-col gap-3">
            <div className="flex-1 space-y-2.5 overflow-y-auto">
              {qaHistory.map((item, idx) => (
                <div
                  key={idx}
                  className={\`rounded-lg border p-2.5 text-xs leading-relaxed \${
                    item.role === 'user'
                      ? 'ml-4 border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30'
                      : 'mr-2 border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                  }\`}
                >
                  <p className="whitespace-pre-wrap">{item.content}</p>
                </div>
              ))}
            </div>

            <form onSubmit={(e) => void sendQuestion(e)} className="flex gap-2">
              <input
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                placeholder="Votre question sur cette page…"
                className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
              />
              <button
                type="submit"
                disabled={isStreaming}
                className="rounded-lg bg-blue-700 px-3 text-white dark:bg-blue-600"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
`,
  },
  {
    path: 'entrypoints/options/index.html',
    language: 'html',
    description: 'Page d’options ouverte dans un onglet navigateur persistant (open_in_tab: true).',
    content: `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Lectora — Options IA</title>
  </head>
  <body class="bg-[#FAFAF9] text-[#111827] dark:bg-[#0B0F17] dark:text-[#F3F4F6]">
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
`,
  },
  {
    path: 'entrypoints/options/style.css',
    language: 'css',
    description: 'Feuille Tailwind v4 de la page d’options.',
    content: `@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));
`,
  },
  {
    path: 'entrypoints/options/main.tsx',
    language: 'tsx',
    description: 'Point de montage React de l’onglet Options.',
    content: `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,
  },
  {
    path: 'entrypoints/options/App.tsx',
    language: 'tsx',
    description: 'Formulaire persistant pour configurer Ollama local ou une API compatible OpenAI et tester les modèles.',
    content: `import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw, Save } from 'lucide-react';
import { fetchModels } from '../../utils/aiClient';
import { TARGET_LANGUAGES } from '../../utils/prompts';
import { DEFAULT_SETTINGS, loadExtensionSettings, saveExtensionSettings } from '../../utils/storage';
import type { LectoraSettings, TranslationMode } from '../../utils/types';

export default function OptionsApp() {
  const [settings, setSettings] = useState<LectoraSettings>(DEFAULT_SETTINGS);
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    void loadExtensionSettings().then((loaded) => {
      setSettings(loaded);
      document.documentElement.classList.toggle('dark', loaded.theme === 'dark');
    });
  }, []);

  const handleSave = async () => {
    await saveExtensionSettings(settings);
    setStatus('Configuration enregistrée localement.');
  };

  const handleTest = async () => {
    setStatus('Test de connexion en cours…');
    try {
      const isOllama = settings.activeProvider === 'ollama';
      const found = await fetchModels({
        provider: settings.activeProvider,
        baseUrl: isOllama ? settings.ollamaBaseUrl : settings.openAiBaseUrl,
        apiKey: isOllama ? undefined : settings.openAiApiKey,
      });
      setModels(found);
      setStatus(\`\${found.length} modèle(s) détecté(s).\`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Erreur de connexion.');
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-6 py-10">
      <header className="border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold">Lectora — Fournisseurs IA</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Cet onglet reste ouvert lorsque vous changez de fenêtre pour copier vos clés API.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setSettings({ ...settings, activeProvider: 'ollama' })}
          className={\`rounded-xl border p-4 text-left text-sm font-medium \${
            settings.activeProvider === 'ollama'
              ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
              : 'border-zinc-200 dark:border-zinc-800'
          }\`}
        >
          Ollama (Local)
        </button>
        <button
          type="button"
          onClick={() => setSettings({ ...settings, activeProvider: 'openai-compatible' })}
          className={\`rounded-xl border p-4 text-left text-sm font-medium \${
            settings.activeProvider === 'openai-compatible'
              ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
              : 'border-zinc-200 dark:border-zinc-800'
          }\`}
        >
          API compatible OpenAI
        </button>
      </div>

      {settings.activeProvider === 'ollama' ? (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <label className="mb-1 block text-xs font-medium">URL Ollama</label>
            <input
              type="url"
              value={settings.ollamaBaseUrl}
              onChange={(e) => setSettings({ ...settings, ollamaBaseUrl: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Modèle</label>
            <input
              type="text"
              value={settings.ollamaModel}
              onChange={(e) => setSettings({ ...settings, ollamaModel: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <label className="mb-1 block text-xs font-medium">URL de base (OpenAI-compatible)</label>
            <input
              type="url"
              value={settings.openAiBaseUrl}
              onChange={(e) => setSettings({ ...settings, openAiBaseUrl: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Clé API</label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={settings.openAiApiKey}
                onChange={(e) => setSettings({ ...settings, openAiApiKey: e.target.value })}
                placeholder="sk-..."
                className="w-full rounded-lg border border-zinc-200 py-2 pr-10 pl-3 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Modèle</label>
            <input
              type="text"
              value={settings.openAiModel}
              onChange={(e) => setSettings({ ...settings, openAiModel: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
        </div>
      )}

      {models.length > 0 && (
        <div className="rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="mb-2 font-medium">Modèles disponibles :</p>
          <div className="flex flex-wrap gap-1.5">
            {models.slice(0, 12).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() =>
                  setSettings((prev) =>
                    prev.activeProvider === 'ollama'
                      ? { ...prev, ollamaModel: m }
                      : { ...prev, openAiModel: m }
                  )
                }
                className="rounded border border-zinc-200 px-2 py-1 font-mono text-[11px] hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 rounded-xl border border-zinc-200 bg-white p-5 sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <label className="mb-1 block text-xs font-medium">Langue de traduction par défaut</label>
          <select
            value={settings.defaultTargetLanguage}
            onChange={(e) => setSettings({ ...settings, defaultTargetLanguage: e.target.value })}
            className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            {TARGET_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium">Mode de traduction par défaut</label>
          <select
            value={settings.defaultTranslationMode}
            onChange={(e) =>
              setSettings({
                ...settings,
                defaultTranslationMode: e.target.value as TranslationMode,
              })
            }
            className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="sidepanel">Afficher dans le panneau latéral</option>
            <option value="inline-dom">Remplacer directement dans la page (HTML)</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void handleTest()}
          className="flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium dark:border-zinc-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Tester et lister les modèles</span>
        </button>

        <button
          type="button"
          onClick={() => void handleSave()}
          className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Enregistrer</span>
        </button>
      </div>

      {status && <p className="text-xs text-zinc-600 dark:text-zinc-300">{status}</p>}
    </div>
  );
}
`,
  },
  {
    path: 'README.md',
    language: 'md',
    description: 'Guide d’installation, compilation Chrome / Firefox et configuration Ollama.',
    content: `# Lectora — Extension Chrome & Firefox (WXT)

Extension construite avec [WXT](https://github.com/wxt-dev/wxt) pour traduire, résumer et interroger vos pages web avec **Ollama local** ou toute **API compatible OpenAI**.

## Démarrage rapide

\`\`\`bash
npm install
\`\`\`

### Développement et build Chrome
\`\`\`bash
npm run dev       # Lance Chrome avec l’extension chargée
npm run build     # Génère .output/chrome-mv3
npm run zip       # Empaquette le .zip pour Chrome Web Store
\`\`\`

### Développement et build Firefox
\`\`\`bash
npm run dev:firefox   # Lance Firefox avec sidebar_action
npm run build:firefox # Génère .output/firefox-mv2
npm run zip:firefox   # Empaquette le .zip pour Firefox Add-ons
\`\`\`

## Autoriser Ollama local depuis Chrome et Firefox

Démarrez Ollama avec la variable d’environnement suivante :
\`\`\`bash
OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*,*" ollama serve
\`\`\`

## Page d’options persistante

Les paramètres et clés API s’ouvrent dans un onglet navigateur dédié (\`open_in_tab: true\`) afin d’éviter la fermeture du formulaire lorsque vous copiez une clé depuis une autre fenêtre.
`,
  },
];

// Minimal valid 16x16 blue square PNG encoded in base64 for Chrome/Firefox manifest icon readiness
const ICON_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAIElEQVR42mNk+M/wPxSMGjCKBsOA0VAwGgqGSygYDQEAAM0fAR8o26f1AAAAAElFTkSuQmCC';

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function downloadWxtProjectZip(): Promise<void> {
  const zip = new JSZip();

  for (const file of WXT_PROJECT_FILES) {
    zip.file(file.path, file.content);
  }

  const iconBytes = base64ToUint8Array(ICON_PNG_BASE64);
  zip.file('public/icon/16.png', iconBytes);
  zip.file('public/icon/32.png', iconBytes);
  zip.file('public/icon/48.png', iconBytes);
  zip.file('public/icon/128.png', iconBytes);

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'lectora-wxt-chrome-firefox.zip';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
