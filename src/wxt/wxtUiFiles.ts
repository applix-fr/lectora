import type { WxtFileEntry } from './wxtTypes';

export const WXT_UI_FILES: WxtFileEntry[] = [
  {
    path: 'entrypoints/sidepanel/index.html',
    language: 'html',
    description: 'Document HTML du panneau latéral (Chrome & Firefox).',
    content: `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Lectora — Panneau latéral</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
`,
  },
  {
    path: 'entrypoints/sidepanel/style.css',
    language: 'css',
    description: 'Styles Tailwind v4 + mode clair/sombre du panneau latéral.',
    content: `@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

body {
  margin: 0;
  font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif;
}
`,
  },
  {
    path: 'entrypoints/sidepanel/main.tsx',
    language: 'tsx',
    description: 'Point d’entrée React du panneau latéral.',
    content: `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`,
  },
  {
    path: 'entrypoints/sidepanel/App.tsx',
    language: 'tsx',
    description:
      'Interface complète du panneau latéral : Traduction (panneau & HTML par lots), Résumé, Q&A, Historique local, export Markdown et sélecteur de profils.',
    content: `import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  History,
  Languages,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Square,
  Trash2,
} from 'lucide-react';
import { streamChatCompletion } from '../../utils/aiClient';
import {
  applyActiveTabDomBlocks,
  collectActiveTabDomBlocks,
  extractActiveTabPage,
  getActiveTabId,
  restoreActiveTabDomOriginal,
} from '../../utils/pageDom';
import {
  TARGET_LANGUAGES,
  buildBatchDomTranslateMessages,
  buildQaMessages,
  buildSummarizeMessages,
  buildTranslateMessages,
  createDomBatches,
  parseBatchDomResponse,
} from '../../utils/prompts';
import {
  DEFAULT_SETTINGS,
  downloadMarkdownFile,
  loadHistory,
  loadSettings,
  saveHistory,
  saveSettings,
  syncFieldsFromProfile,
} from '../../utils/storage';
import type {
  ChatMessage,
  ContextTriggerPayload,
  ExtractedPage,
  HistoryEntry,
  LectoraSettings,
  SidePanelTab,
  SummaryFormat,
  SummaryLength,
  TranslationMode,
  TranslationTone,
} from '../../utils/types';

export default function App() {
  const [settings, setSettings] = useState<LectoraSettings>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [page, setPage] = useState<ExtractedPage | null>(null);
  const [tab, setTab] = useState<SidePanelTab>('translate');
  const [scope, setScope] = useState<'page' | 'selection'>('page');

  const [targetLanguage, setTargetLanguage] = useState<string>('Français');
  const [translationMode, setTranslationMode] = useState<TranslationMode>('sidepanel');
  const [tone, setTone] = useState<TranslationTone>('natural');
  const [translationOutput, setTranslationOutput] = useState<string>('');
  const [domProgress, setDomProgress] = useState<{
    done: number;
    total: number;
    batch: number;
    totalBatches: number;
  } | null>(null);
  const [isDomTranslated, setIsDomTranslated] = useState<boolean>(false);

  const [summaryFormat, setSummaryFormat] = useState<SummaryFormat>('bullets');
  const [summaryLength, setSummaryLength] = useState<SummaryLength>('balanced');
  const [summaryLanguage, setSummaryLanguage] = useState<string>('Français');
  const [summaryOutput, setSummaryOutput] = useState<string>('');

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState<string>('');

  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshActivePage = useCallback(async () => {
    try {
      const extracted = await extractActiveTabPage();
      setPage(extracted);
      setScope(extracted.selection ? 'selection' : 'page');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lecture de page impossible.');
    }
  }, []);

  const appendHistory = useCallback(
    (entry: Omit<HistoryEntry, 'id' | 'createdAt'>) => {
      const next: HistoryEntry[] = [
        { ...entry, id: crypto.randomUUID(), createdAt: Date.now() },
        ...history,
      ].slice(0, 40);
      setHistory(next);
      void saveHistory(next);
    },
    [history]
  );

  useEffect(() => {
    void loadSettings().then((loaded) => {
      setSettings(loaded);
      setTargetLanguage(loaded.defaultTargetLanguage || 'Français');
      setSummaryLanguage(loaded.defaultTargetLanguage || 'Français');
      setTranslationMode(loaded.defaultTranslationMode || 'sidepanel');
    });
    void loadHistory().then(setHistory);
    void refreshActivePage();

    const onStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string
    ) => {
      if (area === 'local' && changes.lectoraSettingsV1?.newValue) {
        const next = changes.lectoraSettingsV1.newValue as LectoraSettings;
        setSettings(next);
        setTargetLanguage(next.defaultTargetLanguage || 'Français');
        setSummaryLanguage(next.defaultTargetLanguage || 'Français');
        setTranslationMode(next.defaultTranslationMode || 'sidepanel');
      }
    };
    browser.storage.onChanged.addListener(onStorageChange);
    return () => browser.storage.onChanged.removeListener(onStorageChange);
  }, [refreshActivePage]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const activeProfile = useMemo(
    () =>
      settings.profiles.find((p) => p.id === settings.activeProfileId) ??
      settings.profiles[0],
    [settings]
  );

  const effectiveText =
    scope === 'selection' && page?.selection ? page.selection : page?.content ?? '';

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleRestoreDom = async () => {
    try {
      const tabId = await getActiveTabId();
      await restoreActiveTabDomOriginal(tabId);
      setIsDomTranslated(false);
      setDomProgress(null);
      setTranslationOutput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restauration impossible.');
    }
  };

  const runTranslate = useCallback(
    async (overrideMode?: TranslationMode, overrideText?: string) => {
      const modeToUse = overrideMode ?? translationMode;
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setError(null);

      try {
        if (modeToUse === 'inline-dom') {
          const tabId = await getActiveTabId();
          const blocks = await collectActiveTabDomBlocks(tabId);
          if (blocks.length === 0) {
            throw new Error('Aucun bloc HTML textuel détecté sur cette page.');
          }
          const batches = createDomBatches(blocks, 1800, 6);
          let completed = 0;
          setTranslationOutput('');
          setDomProgress({
            done: 0,
            total: blocks.length,
            batch: 0,
            totalBatches: batches.length,
          });

          for (let bIdx = 0; bIdx < batches.length; bIdx++) {
            if (controller.signal.aborted) break;
            const batch = batches[bIdx];
            const messages = buildBatchDomTranslateMessages({
              blocks: batch,
              targetLanguage,
              tone,
              customSystemPrompt: settings.customSystemPrompt,
            });
            const raw = await streamChatCompletion({
              settings,
              messages,
              onToken: () => {},
              signal: controller.signal,
            });
            const parsed = parseBatchDomResponse(raw, batch.length);
            const updates: Array<{ index: number; text: string }> = [];

            for (let i = 0; i < batch.length; i++) {
              let translated = parsed[i];
              if (!translated && !controller.signal.aborted) {
                translated = await streamChatCompletion({
                  settings,
                  messages: buildTranslateMessages({
                    text: batch[i].text,
                    targetLanguage,
                    tone,
                    customSystemPrompt: settings.customSystemPrompt,
                  }),
                  onToken: () => {},
                  signal: controller.signal,
                });
              }
              if (translated?.trim()) {
                updates.push({ index: batch[i].index, text: translated.trim() });
              }
              completed += 1;
            }

            if (updates.length > 0) {
              await applyActiveTabDomBlocks(tabId, updates);
            }
            setIsDomTranslated(true);
            setDomProgress({
              done: completed,
              total: blocks.length,
              batch: bIdx + 1,
              totalBatches: batches.length,
            });
          }

          setTranslationOutput(
            \`Traduction HTML en place terminée : \${completed} blocs mis à jour vers \${targetLanguage} (\${batches.length} lots).\`
          );
          return;
        }

        const sourceText = overrideText ?? effectiveText;
        if (!sourceText.trim()) {
          throw new Error('Aucun texte détecté sur cet onglet.');
        }

        setTranslationOutput('');
        const messages = buildTranslateMessages({
          text: sourceText,
          targetLanguage,
          tone,
          pageTitle: page?.title,
          customSystemPrompt: settings.customSystemPrompt,
        });
        const final = await streamChatCompletion({
          settings,
          messages,
          onToken: setTranslationOutput,
          signal: controller.signal,
        });
        if (final.trim() && page) {
          appendHistory({
            kind: 'translate',
            title: page.title,
            url: page.url,
            language: targetLanguage,
            model: activeProfile?.model || settings.ollamaModel,
            content: final.trim(),
          });
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Erreur de traduction.');
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [
      activeProfile?.model,
      appendHistory,
      effectiveText,
      page,
      settings,
      targetLanguage,
      tone,
      translationMode,
    ]
  );

  const runSummarize = useCallback(
    async (overrideText?: string) => {
      const sourceText = overrideText ?? effectiveText;
      if (!sourceText.trim() || !page) {
        setError('Aucun texte détecté à résumer.');
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setError(null);
      setSummaryOutput('');

      try {
        const messages = buildSummarizeMessages({
          text: sourceText,
          title: page.title,
          url: page.url,
          format: summaryFormat,
          length: summaryLength,
          outputLanguage: summaryLanguage,
          customSystemPrompt: settings.customSystemPrompt,
        });
        const final = await streamChatCompletion({
          settings,
          messages,
          onToken: setSummaryOutput,
          signal: controller.signal,
        });
        if (final.trim()) {
          appendHistory({
            kind: 'summarize',
            title: page.title,
            url: page.url,
            language: summaryLanguage,
            model: activeProfile?.model || settings.ollamaModel,
            content: final.trim(),
          });
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Erreur de synthèse.');
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [
      activeProfile?.model,
      appendHistory,
      effectiveText,
      page,
      settings,
      summaryFormat,
      summaryLanguage,
      summaryLength,
    ]
  );

  const runQa = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || !page || isStreaming) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmed,
      createdAt: Date.now(),
    };
    const assistantId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
    };

    const nextHistory = [...chatHistory, userMsg];
    setChatHistory([...nextHistory, assistantMsg]);
    setQuestion('');

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setError(null);

    try {
      const messages = buildQaMessages({
        contextText: effectiveText,
        title: page.title,
        url: page.url,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        question: trimmed,
        customSystemPrompt: settings.customSystemPrompt,
      });
      await streamChatCompletion({
        settings,
        messages,
        onToken: (full) => {
          setChatHistory((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: full } : m))
          );
        },
        signal: controller.signal,
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Erreur Q&A.');
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    const handleTrigger = async (payload?: ContextTriggerPayload) => {
      if (!payload) return;
      await refreshActivePage();
      setTab(payload.action);
      if (payload.scope === 'selection' && payload.selectionText) {
        setScope('selection');
      } else {
        setScope(payload.scope);
      }

      if (payload.action === 'translate') {
        if (payload.forceInlineDom) {
          setTranslationMode('inline-dom');
          void runTranslate('inline-dom');
        } else {
          void runTranslate('sidepanel', payload.selectionText);
        }
      } else if (payload.action === 'summarize') {
        void runSummarize(payload.selectionText);
      }
    };

    const sessionStore = browser.storage.session ?? browser.storage.local;
    void sessionStore.get('lectoraPendingTrigger').then((res) => {
      const pending = res.lectoraPendingTrigger as ContextTriggerPayload | undefined;
      if (pending && Date.now() - pending.timestamp < 15000) {
        void sessionStore.remove('lectoraPendingTrigger');
        void handleTrigger(pending);
      }
    });

    const listener = (message: { type?: string; payload?: ContextTriggerPayload }) => {
      if (message?.type === 'CONTEXT_TRIGGER' && message.payload) {
        void handleTrigger(message.payload);
      }
    };
    browser.runtime.onMessage.addListener(listener);
    return () => browser.runtime.onMessage.removeListener(listener);
  }, [refreshActivePage, runSummarize, runTranslate]);

  const handleProfileSwitch = (profileId: string) => {
    const found = settings.profiles.find((p) => p.id === profileId);
    if (!found) return;
    const updated = syncFieldsFromProfile(settings, found);
    setSettings(updated);
    void saveSettings(updated);
  };

  return (
    <div className="flex h-screen flex-col bg-[#F7F6F3] text-zinc-900 dark:bg-[#0B0F17] dark:text-zinc-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-[#111827]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tracking-tight">Lectora</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              · {activeProfile?.name || 'Profil IA'}
            </span>
          </div>
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            {page ? \`\${page.domain} · \${page.wordCount} mots\` : 'Lecture de l’onglet…'}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void refreshActivePage()}
            title="Actualiser la page active"
            className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void browser.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}
            title="Ouvrir les options (onglet persistant)"
            className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav className="grid grid-cols-4 border-b border-zinc-200 bg-white px-2 dark:border-zinc-800 dark:bg-[#111827]">
        {(
          [
            { id: 'translate', label: 'Traduire', icon: Languages },
            { id: 'summarize', label: 'Résumer', icon: FileText },
            { id: 'qa', label: 'Q&A', icon: MessageSquare },
            { id: 'history', label: 'Historique', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={\`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors \${
                active
                  ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }\`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Scope Bar */}
      {tab !== 'history' && (
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] dark:border-zinc-800 dark:bg-[#0F1420]">
          <span className="text-zinc-500 dark:text-zinc-400">Source :</span>
          <div className="flex items-center gap-1 rounded-md bg-zinc-200/70 p-0.5 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setScope('page')}
              className={\`rounded px-2 py-0.5 font-medium \${
                scope === 'page'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }\`}
            >
              Page entière
            </button>
            <button
              type="button"
              disabled={!page?.selection}
              onClick={() => setScope('selection')}
              className={\`rounded px-2 py-0.5 font-medium disabled:opacity-40 \${
                scope === 'selection'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }\`}
            >
              Sélection
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 space-y-3 overflow-y-auto p-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'translate' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-[#111827]"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as TranslationTone)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-[#111827]"
              >
                <option value="natural">Naturel</option>
                <option value="faithful">Fidèle</option>
                <option value="simplified">Simplifié</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-200/70 p-1 text-xs dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => setTranslationMode('sidepanel')}
                className={\`rounded-md py-1.5 font-medium \${
                  translationMode === 'sidepanel'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }\`}
              >
                Panneau latéral
              </button>
              <button
                type="button"
                onClick={() => setTranslationMode('inline-dom')}
                className={\`rounded-md py-1.5 font-medium \${
                  translationMode === 'inline-dom'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }\`}
              >
                Page HTML directe
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Arrêter</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runTranslate()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-700 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                >
                  <Languages className="h-3.5 w-3.5" />
                  <span>
                    {translationMode === 'inline-dom'
                      ? \`Traduire le HTML (\${targetLanguage})\`
                      : \`Traduire vers \${targetLanguage}\`}
                  </span>
                </button>
              )}

              {isDomTranslated && !isStreaming && (
                <button
                  type="button"
                  onClick={() => void handleRestoreDom()}
                  title="Restaurer le texte original"
                  className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#111827] dark:text-zinc-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Original</span>
                </button>
              )}
            </div>

            {domProgress && (
              <div className="rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-[#111827]">
                <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                  <span>
                    Lot {domProgress.batch}/{domProgress.totalBatches}
                  </span>
                  <span>
                    {domProgress.done}/{domProgress.total} blocs
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full bg-blue-700 transition-all dark:bg-blue-500"
                    style={{
                      width: \`\${Math.round((domProgress.done / Math.max(1, domProgress.total)) * 100)}%\`,
                    }}
                  />
                </div>
              </div>
            )}

            {translationOutput && (
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 text-xs leading-relaxed dark:border-zinc-800 dark:bg-[#111827]">
                <div className="mb-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyText('tr', translationOutput)}
                    className="flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {copiedId === 'tr' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === 'tr' ? 'Copié' : 'Copier'}</span>
                  </button>
                  {page && (
                    <button
                      type="button"
                      onClick={() => downloadMarkdownFile(page.title, page.url, translationOutput)}
                      className="flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <Download className="h-3 w-3" />
                      <span>.md</span>
                    </button>
                  )}
                </div>
                <div className="whitespace-pre-wrap">{translationOutput}</div>
              </div>
            )}
          </div>
        )}

        {tab === 'summarize' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <select
                value={summaryFormat}
                onChange={(e) => setSummaryFormat(e.target.value as SummaryFormat)}
                className="rounded-lg border border-zinc-200 bg-white px-2 py-2 text-xs dark:border-zinc-700 dark:bg-[#111827]"
              >
                <option value="bullets">Points clés</option>
                <option value="executive">Synthèse</option>
                <option value="outline">Plan</option>
              </select>
              <select
                value={summaryLength}
                onChange={(e) => setSummaryLength(e.target.value as SummaryLength)}
                className="rounded-lg border border-zinc-200 bg-white px-2 py-2 text-xs dark:border-zinc-700 dark:bg-[#111827]"
              >
                <option value="concise">Court</option>
                <option value="balanced">Équilibré</option>
                <option value="detailed">Détaillé</option>
              </select>
              <select
                value={summaryLanguage}
                onChange={(e) => setSummaryLanguage(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-2 py-2 text-xs dark:border-zinc-700 dark:bg-[#111827]"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-900 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Arrêter</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void runSummarize()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Résumer</span>
              </button>
            )}

            {summaryOutput && (
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 text-xs leading-relaxed dark:border-zinc-800 dark:bg-[#111827]">
                <div className="mb-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => void copyText('sum', summaryOutput)}
                    className="flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {copiedId === 'sum' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedId === 'sum' ? 'Copié' : 'Copier'}</span>
                  </button>
                  {page && (
                    <button
                      type="button"
                      onClick={() => downloadMarkdownFile(page.title, page.url, summaryOutput)}
                      className="flex items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-[11px] hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <Download className="h-3 w-3" />
                      <span>.md</span>
                    </button>
                  )}
                </div>
                <div className="whitespace-pre-wrap">{summaryOutput}</div>
              </div>
            )}
          </div>
        )}

        {tab === 'qa' && (
          <div className="flex flex-col gap-3">
            {chatHistory.length === 0 ? (
              <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-3 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-[#111827] dark:text-zinc-400">
                <p>Posez une question sur la page active :</p>
                {[
                  'Quels sont les points essentiels de cette page ?',
                  'Quelles limites ou nuances sont évoquées ?',
                ].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void runQa(s)}
                    className="block w-full rounded-md border border-zinc-200 px-2.5 py-2 text-left text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : (
              chatHistory.map((m) => (
                <div
                  key={m.id}
                  className={\`rounded-lg px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap \${
                    m.role === 'user'
                      ? 'ml-6 bg-blue-700 text-white dark:bg-blue-600'
                      : 'mr-4 border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111827]'
                  }\`}
                >
                  {m.content || (isStreaming ? 'Rédaction…' : '')}
                </div>
              ))
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runQa(question);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Votre question…"
                className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-700 dark:border-zinc-700 dark:bg-[#111827]"
              />
              <button
                type="submit"
                disabled={isStreaming || !question.trim()}
                className="rounded-lg bg-blue-700 px-3 py-2 text-white disabled:opacity-40 dark:bg-blue-600"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-2.5">
            {history.length === 0 ? (
              <p className="rounded-lg border border-zinc-200 bg-white p-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-[#111827] dark:text-zinc-400">
                Aucune traduction ou synthèse enregistrée pour le moment.
              </p>
            ) : (
              <>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setHistory([]);
                      void saveHistory([]);
                    }}
                    className="text-[11px] text-zinc-500 hover:text-red-600 dark:text-zinc-400"
                  >
                    Tout effacer
                  </button>
                </div>
                {history.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-[#111827]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{entry.title}</p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {entry.kind === 'translate' ? 'Traduction' : 'Résumé'} · {entry.language} · {entry.model}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => downloadMarkdownFile(entry.title, entry.url, entry.content)}
                          title="Exporter en Markdown"
                          className="rounded p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = history.filter((item) => item.id !== entry.id);
                            setHistory(next);
                            void saveHistory(next);
                          }}
                          title="Supprimer"
                          className="rounded p-1 text-zinc-500 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-[11px] text-zinc-600 dark:text-zinc-300">
                      {entry.content}
                    </p>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </main>

      {/* Footer Profile Switcher */}
      <footer className="flex items-center justify-between gap-2 border-t border-zinc-200 bg-white px-4 py-2 text-[11px] dark:border-zinc-800 dark:bg-[#111827]">
        <select
          value={activeProfile?.id ?? ''}
          onChange={(e) => handleProfileSwitch(e.target.value)}
          className="max-w-[190px] truncate rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium dark:border-zinc-700 dark:bg-[#1A2232]"
        >
          {settings.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.model})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void browser.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}
          className="font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          Configurer profils
        </button>
      </footer>
    </div>
  );
}
`,
  },
  {
    path: 'entrypoints/options/index.html',
    language: 'html',
    description: 'Document HTML de la page d’options persistante (open_in_tab: true).',
    content: `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Lectora — Options & Profils IA</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
`,
  },
  {
    path: 'entrypoints/options/style.css',
    language: 'css',
    description: 'Styles Tailwind v4 de la page d’options persistante.',
    content: `@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

body {
  margin: 0;
  font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif;
}
`,
  },
  {
    path: 'entrypoints/options/main.tsx',
    language: 'tsx',
    description: 'Point d’entrée React de la page d’options.',
    content: `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`,
  },
  {
    path: 'entrypoints/options/App.tsx',
    language: 'tsx',
    description:
      'Page d’options en onglet persistant : gestion multi-profils IA, demande de permission d’hôte optionnelle, langue par défaut Français, mode HTML et raccourcis.',
    content: `import { useEffect, useState } from 'react';
import { Check, CopyPlus, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { testAndFetchModels } from '../../utils/aiClient';
import { TARGET_LANGUAGES } from '../../utils/prompts';
import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  loadSettings,
  saveSettings,
  syncFieldsFromProfile,
} from '../../utils/storage';
import type { AIProfile, AIProviderType, LectoraSettings, TranslationMode } from '../../utils/types';

async function requestHostPermissionIfNeeded(baseUrl: string): Promise<void> {
  try {
    const parsed = new URL(baseUrl);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return;
    }
    const originPattern = \`\${parsed.protocol}//\${parsed.hostname}/*\`;
    if (browser.permissions?.request) {
      await browser.permissions.request({ origins: [originPattern] });
    }
  } catch {
    // ignore malformed URLs before validation
  }
}

export default function App() {
  const [settings, setSettings] = useState<LectoraSettings>(DEFAULT_SETTINGS);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('ollama-local');
  const [showKey, setShowKey] = useState<boolean>(false);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testing, setTesting] = useState<boolean>(false);
  const [savedToast, setSavedToast] = useState<boolean>(false);

  useEffect(() => {
    void loadSettings().then((loaded) => {
      setSettings(loaded);
      setSelectedProfileId(loaded.activeProfileId || loaded.profiles[0]?.id || 'ollama-local');
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const activeProfile =
    settings.profiles.find((p) => p.id === selectedProfileId) ?? settings.profiles[0];

  const updateProfile = (patch: Partial<AIProfile>) => {
    if (!activeProfile) return;
    const nextProfiles = settings.profiles.map((p) =>
      p.id === activeProfile.id ? { ...p, ...patch } : p
    );
    const updatedProfile = nextProfiles.find((p) => p.id === activeProfile.id)!;
    const nextSettings =
      settings.activeProfileId === activeProfile.id
        ? syncFieldsFromProfile({ ...settings, profiles: nextProfiles }, updatedProfile)
        : { ...settings, profiles: nextProfiles };
    setSettings(nextSettings);
  };

  const addProfile = (provider: AIProviderType) => {
    const newProfile: AIProfile =
      provider === 'ollama'
        ? {
            id: crypto.randomUUID(),
            name: \`Ollama #\${settings.profiles.length + 1}\`,
            provider: 'ollama',
            baseUrl: 'http://localhost:11434',
            apiKey: '',
            model: 'llama3.2',
          }
        : {
            id: crypto.randomUUID(),
            name: \`API #\${settings.profiles.length + 1}\`,
            provider: 'openai-compatible',
            baseUrl: 'https://api.openai.com/v1',
            apiKey: '',
            model: 'gpt-4o-mini',
            presetId: 'openai',
          };
    const next = syncFieldsFromProfile(
      { ...settings, profiles: [...settings.profiles, newProfile] },
      newProfile
    );
    setSettings(next);
    setSelectedProfileId(newProfile.id);
  };

  const duplicateProfile = () => {
    if (!activeProfile) return;
    const copy: AIProfile = {
      ...activeProfile,
      id: crypto.randomUUID(),
      name: \`\${activeProfile.name} (copie)\`,
    };
    const next = syncFieldsFromProfile(
      { ...settings, profiles: [...settings.profiles, copy] },
      copy
    );
    setSettings(next);
    setSelectedProfileId(copy.id);
  };

  const deleteProfile = () => {
    if (!activeProfile || settings.profiles.length <= 1) return;
    const remaining = settings.profiles.filter((p) => p.id !== activeProfile.id);
    const fallback = remaining[0];
    const next = syncFieldsFromProfile({ ...settings, profiles: remaining }, fallback);
    setSettings(next);
    setSelectedProfileId(fallback.id);
  };

  const handleSave = async () => {
    if (activeProfile) {
      await requestHostPermissionIfNeeded(activeProfile.baseUrl);
    }
    const synced = activeProfile ? syncFieldsFromProfile(settings, activeProfile) : settings;
    setSettings(synced);
    await saveSettings(synced);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleTest = async () => {
    if (!activeProfile) return;
    setTesting(true);
    setStatus(null);
    try {
      await requestHostPermissionIfNeeded(activeProfile.baseUrl);
      const res = await testAndFetchModels({
        provider: activeProfile.provider,
        baseUrl: activeProfile.baseUrl,
        apiKey: activeProfile.apiKey,
      });
      setModels(res.models);
      setStatus({ ok: true, msg: res.message });
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Échec de connexion.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F3] px-6 py-10 text-zinc-900 dark:bg-[#0B0F17] dark:text-zinc-100">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
              Onglet d’options persistant · Chrome & Firefox
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Configuration IA & Profils Lectora
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Créez plusieurs profils (Ollama, Groq, OpenAI, Mistral, LM Studio) sans fermer
              l’onglet en changeant de fenêtre pour copier vos clés API.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={settings.theme}
              onChange={(e) =>
                setSettings((s) => ({ ...s, theme: e.target.value as 'light' | 'dark' }))
              }
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-[#111827]"
            >
              <option value="light">Thème clair</option>
              <option value="dark">Thème sombre</option>
            </select>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              {savedToast && <Check className="h-3.5 w-3.5" />}
              <span>{savedToast ? 'Enregistré' : 'Enregistrer'}</span>
            </button>
          </div>
        </div>

        {/* Multi-profile manager */}
        <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Profils IA configurés</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => addProfile('ollama')}
                className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Ollama</span>
              </button>
              <button
                type="button"
                onClick={() => addProfile('openai-compatible')}
                className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>API OpenAI</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {settings.profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedProfileId(p.id);
                  setModels([]);
                  setStatus(null);
                }}
                className={\`rounded-lg border px-3 py-1.5 text-xs font-medium \${
                  p.id === activeProfile?.id
                    ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-300'
                }\`}
              >
                {p.name}
              </button>
            ))}
          </div>

          {activeProfile && (
            <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Nom du profil</label>
                  <input
                    type="text"
                    value={activeProfile.name}
                    onChange={(e) => updateProfile({ name: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Type de fournisseur</label>
                  <select
                    value={activeProfile.provider}
                    onChange={(e) => {
                      const nextProvider = e.target.value as AIProviderType;
                      updateProfile(
                        nextProvider === 'ollama'
                          ? { provider: 'ollama', baseUrl: 'http://localhost:11434', model: 'llama3.2' }
                          : {
                              provider: 'openai-compatible',
                              baseUrl: 'https://api.openai.com/v1',
                              model: 'gpt-4o-mini',
                              presetId: 'openai',
                            }
                      );
                    }}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
                  >
                    <option value="ollama">Ollama Local</option>
                    <option value="openai-compatible">API compatible OpenAI</option>
                  </select>
                </div>
              </div>

              {activeProfile.provider === 'openai-compatible' && (
                <div>
                  <label className="mb-1 block text-xs font-medium">Préréglage rapide</label>
                  <div className="flex flex-wrap gap-1.5">
                    {PROVIDER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          updateProfile({
                            presetId: preset.id,
                            baseUrl: preset.baseUrl,
                            model: preset.defaultModel || activeProfile.model,
                          })
                        }
                        className={\`rounded-md border px-2.5 py-1 text-xs \${
                          activeProfile.presetId === preset.id
                            ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                            : 'border-zinc-200 dark:border-zinc-700'
                        }\`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">URL de base</label>
                <input
                  type="url"
                  value={activeProfile.baseUrl}
                  onChange={(e) => updateProfile({ baseUrl: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
                />
              </div>

              {activeProfile.provider === 'openai-compatible' && (
                <div>
                  <label className="mb-1 block text-xs font-medium">Clé API</label>
                  <div className="flex gap-2">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={activeProfile.apiKey}
                      onChange={(e) => updateProfile({ apiKey: e.target.value })}
                      placeholder="sk-..."
                      className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="rounded-lg border border-zinc-200 px-3 dark:border-zinc-700"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">Modèle</label>
                <input
                  type="text"
                  value={activeProfile.model}
                  onChange={(e) => updateProfile({ model: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
                />
                {models.length > 0 && (
                  <select
                    value={activeProfile.model}
                    onChange={(e) => updateProfile({ model: e.target.value })}
                    className="mt-2 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
                  >
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={testing}
                    onClick={() => void handleTest()}
                    className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {testing ? 'Test…' : 'Tester & Charger les modèles'}
                  </button>
                  {status && (
                    <span
                      className={\`text-xs \${
                        status.ok
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }\`}
                    >
                      {status.msg}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={duplicateProfile}
                    className="flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                    <span>Dupliquer</span>
                  </button>
                  {settings.profiles.length > 1 && (
                    <button
                      type="button"
                      onClick={deleteProfile}
                      className="flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Translation & Reading Preferences */}
        <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#111827]">
          <h2 className="text-sm font-semibold">Préférences de lecture & traduction</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Langue cible par défaut
              </label>
              <select
                value={settings.defaultTargetLanguage}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, defaultTargetLanguage: e.target.value }))
                }
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Mode de traduction par défaut
              </label>
              <select
                value={settings.defaultTranslationMode}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    defaultTranslationMode: e.target.value as TranslationMode,
                  }))
                }
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
              >
                <option value="sidepanel">Panneau latéral</option>
                <option value="inline-dom">Page HTML directe (en place)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Température ({settings.temperature.toFixed(1)})
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={settings.temperature}
              onChange={(e) =>
                setSettings((s) => ({ ...s, temperature: Number.parseFloat(e.target.value) }))
              }
              className="w-full accent-blue-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Instructions système supplémentaires (optionnel)
            </label>
            <textarea
              rows={2}
              value={settings.customSystemPrompt}
              onChange={(e) =>
                setSettings((s) => ({ ...s, customSystemPrompt: e.target.value }))
              }
              placeholder="Ex. : Conserve les termes techniques en anglais entre parenthèses."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-700 dark:bg-[#0B0F17]"
            />
          </div>
        </section>

        {/* Shortcuts */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#111827]">
          <h2 className="text-sm font-semibold">Raccourcis clavier natifs</h2>
          <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-[#0B0F17]">
              <p className="font-mono font-semibold">Alt + L</p>
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">Ouvrir le panneau Lectora</p>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-[#0B0F17]">
              <p className="font-mono font-semibold">Alt + T</p>
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">Traduire la page en HTML</p>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-[#0B0F17]">
              <p className="font-mono font-semibold">Alt + S</p>
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">Résumer la page active</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
`,
  },
];
