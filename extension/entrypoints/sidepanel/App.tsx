import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
            `Traduction HTML en place terminée : ${completed} blocs mis à jour vers ${targetLanguage} (${batches.length} lots).`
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
            {page ? `${page.domain} · ${page.wordCount} mots` : 'Lecture de l’onglet…'}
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
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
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
              className={`rounded px-2 py-0.5 font-medium ${
                scope === 'page'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Page entière
            </button>
            <button
              type="button"
              disabled={!page?.selection}
              onClick={() => setScope('selection')}
              className={`rounded px-2 py-0.5 font-medium disabled:opacity-40 ${
                scope === 'selection'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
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
                className={`rounded-md py-1.5 font-medium ${
                  translationMode === 'sidepanel'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Panneau latéral
              </button>
              <button
                type="button"
                onClick={() => setTranslationMode('inline-dom')}
                className={`rounded-md py-1.5 font-medium ${
                  translationMode === 'inline-dom'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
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
                      ? `Traduire le HTML (${targetLanguage})`
                      : `Traduire vers ${targetLanguage}`}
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
                      width: `${Math.round((domProgress.done / Math.max(1, domProgress.total)) * 100)}%`,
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
                  className={`rounded-lg px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'ml-6 bg-blue-700 text-white dark:bg-blue-600'
                      : 'mr-4 border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111827]'
                  }`}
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
