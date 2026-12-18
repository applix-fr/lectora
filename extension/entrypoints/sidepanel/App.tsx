import React, { useEffect, useRef, useState } from 'react';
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
          setDomProgress(`${i + 1} / ${blocks.length} blocs traduits dans la page`);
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
          className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
            tab === 'translate' ? 'bg-white shadow-xs dark:bg-zinc-800' : 'text-zinc-500'
          }`}
        >
          <Languages className="h-3.5 w-3.5" />
          <span>Traduire</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('summarize')}
          className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
            tab === 'summarize' ? 'bg-white shadow-xs dark:bg-zinc-800' : 'text-zinc-500'
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Résumer</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('qa')}
          className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
            tab === 'qa' ? 'bg-white shadow-xs dark:bg-zinc-800' : 'text-zinc-500'
          }`}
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
                  className={`rounded-md py-1.5 text-[11px] font-medium ${
                    translationMode === 'sidepanel'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-500'
                  }`}
                >
                  Dans le panneau
                </button>
                <button
                  type="button"
                  onClick={() => setTranslationMode('inline-dom')}
                  className={`rounded-md py-1.5 text-[11px] font-medium ${
                    translationMode === 'inline-dom'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                      : 'text-zinc-500'
                  }`}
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
                  className={`rounded-lg border p-2.5 text-xs leading-relaxed ${
                    item.role === 'user'
                      ? 'ml-4 border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30'
                      : 'mr-2 border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                  }`}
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
