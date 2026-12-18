import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  Eraser,
  Languages,
  ListChecks,
  MessageSquare,
  Moon,
  RotateCcw,
  Send,
  Settings,
  Square,
  Sun,
  X,
} from 'lucide-react';
import { getActiveProviderDetails, streamChatCompletion } from '../services/aiClient';
import {
  TARGET_LANGUAGES,
  buildQaMessages,
  buildSummarizeMessages,
  buildTranslateMessages,
} from '../services/prompts';
import type {
  ChatMessage,
  ContextMenuTrigger,
  LectoraSettings,
  PageContext,
  SidePanelTab,
  SummaryFormat,
  SummaryLength,
  TranslationMode,
  TranslationTone,
} from '../types/lectora';
import { SimpleMarkdown } from './SimpleMarkdown';

interface SidePanelViewProps {
  page: PageContext;
  settings: LectoraSettings;
  contextTrigger: ContextMenuTrigger | null;
  isDomTranslated: boolean;
  onApplyDomTranslation: (nextTitle: string, nextContent: string, language: string) => void;
  onRestoreDomOriginal: () => void;
  onClearSelection: () => void;
  onToggleTheme: () => void;
  onOpenOptionsTab: () => void;
  onSwitchProviderQuick: (provider: 'ollama' | 'openai-compatible') => void;
}

export function SidePanelView({
  page,
  settings,
  contextTrigger,
  isDomTranslated,
  onApplyDomTranslation,
  onRestoreDomOriginal,
  onClearSelection,
  onToggleTheme,
  onOpenOptionsTab,
  onSwitchProviderQuick,
}: SidePanelViewProps) {
  const [activeTab, setActiveTab] = useState<SidePanelTab>('translate');

  // Translation state
  const [targetLanguage, setTargetLanguage] = useState<string>(settings.defaultTargetLanguage);
  const [translationTone, setTranslationTone] = useState<TranslationTone>('natural');
  const [translationMode, setTranslationMode] = useState<TranslationMode>(
    settings.defaultTranslationMode
  );
  const [translateScope, setTranslateScope] = useState<'page' | 'selection'>('page');
  const [translationOutput, setTranslationOutput] = useState<string>('');
  const [domProgress, setDomProgress] = useState<{ done: number; total: number } | null>(null);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);

  // Summarization state
  const [summaryFormat, setSummaryFormat] = useState<SummaryFormat>('bullets');
  const [summaryLength, setSummaryLength] = useState<SummaryLength>('balanced');
  const [summaryScope, setSummaryScope] = useState<'page' | 'selection'>('page');
  const [summaryOutput, setSummaryOutput] = useState<string>('');
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);

  // Q&A state
  const [qaInput, setQaInput] = useState<string>('');
  const [qaMessages, setQaMessages] = useState<ChatMessage[]>([]);
  const [isAnswering, setIsAnswering] = useState<boolean>(false);
  const [qaScope, setQaScope] = useState<'page' | 'selection'>('page');

  // Shared UX state
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const qaEndRef = useRef<HTMLDivElement | null>(null);

  const activeDetails = getActiveProviderDetails(settings);

  useEffect(() => {
    setTargetLanguage(settings.defaultTargetLanguage);
  }, [settings.defaultTargetLanguage]);

  useEffect(() => {
    setTranslationMode(settings.defaultTranslationMode);
  }, [settings.defaultTranslationMode]);

  useEffect(() => {
    if (!page.selection.trim()) {
      setTranslateScope('page');
      setSummaryScope('page');
      setQaScope('page');
    }
  }, [page.selection]);

  useEffect(() => {
    abortCurrent();
    setTranslationOutput('');
    setDomProgress(null);
    setSummaryOutput('');
    setQaMessages([]);
    setErrorMessage(null);
  }, [page.id]);

  useEffect(() => {
    qaEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [qaMessages, isAnswering]);

  const abortCurrent = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsTranslating(false);
    setIsSummarizing(false);
    setIsAnswering(false);
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const runTranslate = async (overrideScope?: 'page' | 'selection', overrideText?: string) => {
    abortCurrent();
    setErrorMessage(null);
    const scope = overrideScope ?? translateScope;
    const textToTranslate =
      overrideText ??
      (scope === 'selection' && page.selection.trim() ? page.selection : page.content);

    if (!textToTranslate.trim()) {
      setErrorMessage('Aucun texte disponible sur cette page.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsTranslating(true);

    try {
      if (translationMode === 'inline-dom') {
        if (scope === 'selection' && page.selection.trim()) {
          setDomProgress({ done: 0, total: 1 });
          let currentTitle = page.title;
          const originalSelection = page.selection.trim();
          const messages = buildTranslateMessages({
            text: originalSelection,
            targetLanguage,
            tone: translationTone,
            customSystemPrompt: settings.customSystemPrompt,
          });
          await streamChatCompletion({
            settings,
            messages,
            signal: controller.signal,
            onToken: (translated) => {
              const updatedContent = page.content.includes(originalSelection)
                ? page.content.replace(originalSelection, translated)
                : translated;
              if (currentTitle === originalSelection) {
                currentTitle = translated;
              }
              onApplyDomTranslation(currentTitle, updatedContent, targetLanguage);
            },
          });
          setDomProgress({ done: 1, total: 1 });
        } else {
          const paragraphs = page.content.split(/\n\n+/).filter((p) => p.trim().length > 0);
          const totalBlocks = 1 + paragraphs.length;
          let workingTitle = page.title;
          const workingParagraphs = [...paragraphs];
          setDomProgress({ done: 0, total: totalBlocks });

          // 1. Translate title directly in page HTML
          const titleMessages = buildTranslateMessages({
            text: page.title,
            targetLanguage,
            tone: translationTone,
            customSystemPrompt: settings.customSystemPrompt,
          });
          workingTitle = await streamChatCompletion({
            settings,
            messages: titleMessages,
            signal: controller.signal,
            onToken: (partialTitle) => {
              onApplyDomTranslation(
                partialTitle.trim() || page.title,
                workingParagraphs.join('\n\n'),
                targetLanguage
              );
            },
          });
          setDomProgress({ done: 1, total: totalBlocks });

          // 2. Translate each paragraph sequentially and update page HTML live
          for (let i = 0; i < paragraphs.length; i++) {
            if (controller.signal.aborted) break;
            const paraMessages = buildTranslateMessages({
              text: paragraphs[i],
              targetLanguage,
              tone: translationTone,
              customSystemPrompt: settings.customSystemPrompt,
            });
            const translatedPara = await streamChatCompletion({
              settings,
              messages: paraMessages,
              signal: controller.signal,
              onToken: (partialPara) => {
                const previewParagraphs = [...workingParagraphs];
                previewParagraphs[i] = partialPara;
                onApplyDomTranslation(
                  workingTitle.trim() || page.title,
                  previewParagraphs.join('\n\n'),
                  targetLanguage
                );
              },
            });
            workingParagraphs[i] = translatedPara.trim() || paragraphs[i];
            onApplyDomTranslation(
              workingTitle.trim() || page.title,
              workingParagraphs.join('\n\n'),
              targetLanguage
            );
            setDomProgress({ done: i + 2, total: totalBlocks });
          }
        }
      } else {
        setDomProgress(null);
        setTranslationOutput('');
        const messages = buildTranslateMessages({
          text: textToTranslate,
          targetLanguage,
          tone: translationTone,
          pageTitle: scope === 'page' ? page.title : undefined,
          customSystemPrompt: settings.customSystemPrompt,
        });

        await streamChatCompletion({
          settings,
          messages,
          signal: controller.signal,
          onToken: (text) => setTranslationOutput(text),
        });
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMessage(err instanceof Error ? err.message : 'Erreur lors de la traduction.');
      }
    } finally {
      setIsTranslating(false);
      abortRef.current = null;
    }
  };

  const runSummarize = async (overrideScope?: 'page' | 'selection', overrideText?: string) => {
    abortCurrent();
    setErrorMessage(null);
    const scope = overrideScope ?? summaryScope;
    const textToSummarize =
      overrideText ??
      (scope === 'selection' && page.selection.trim() ? page.selection : page.content);

    if (!textToSummarize.trim()) {
      setErrorMessage('Aucun contenu à résumer.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsSummarizing(true);
    setSummaryOutput('');

    try {
      const messages = buildSummarizeMessages({
        text: textToSummarize,
        title: page.title,
        url: page.url,
        format: summaryFormat,
        length: summaryLength,
        outputLanguage: targetLanguage,
        customSystemPrompt: settings.customSystemPrompt,
      });

      await streamChatCompletion({
        settings,
        messages,
        signal: controller.signal,
        onToken: (text) => setSummaryOutput(text),
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMessage(err instanceof Error ? err.message : 'Erreur lors du résumé.');
      }
    } finally {
      setIsSummarizing(false);
      abortRef.current = null;
    }
  };

  const runAskQuestion = async (questionText?: string, overrideScope?: 'page' | 'selection') => {
    const query = (questionText ?? qaInput).trim();
    if (!query || isAnswering) return;

    abortCurrent();
    setErrorMessage(null);
    if (!questionText) setQaInput('');

    const scope = overrideScope ?? qaScope;
    const contextText =
      scope === 'selection' && page.selection.trim() ? page.selection : page.content;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
      scopeLabel: scope === 'selection' ? 'Passage sélectionné' : 'Page complète',
      createdAt: Date.now(),
    };

    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: Date.now() + 1,
    };

    const historyForPrompt = qaMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setQaMessages((prev) => [...prev, userMsg, assistantMsg]);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsAnswering(true);

    try {
      const messages = buildQaMessages({
        contextText,
        title: page.title,
        url: page.url,
        history: historyForPrompt,
        question: query,
        customSystemPrompt: settings.customSystemPrompt,
      });

      await streamChatCompletion({
        settings,
        messages,
        signal: controller.signal,
        onToken: (accumulated) => {
          setQaMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
          );
        },
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        const errMsg = err instanceof Error ? err.message : 'Erreur lors de la réponse.';
        setErrorMessage(errMsg);
        setQaMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId && !m.content ? { ...m, content: `Erreur : ${errMsg}` } : m
          )
        );
      }
    } finally {
      setIsAnswering(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!contextTrigger) return;
    setActiveTab(contextTrigger.action);
    setErrorMessage(null);

    if (contextTrigger.action === 'translate') {
      setTranslateScope(contextTrigger.scope);
      void runTranslate(contextTrigger.scope, contextTrigger.selectionText);
    } else if (contextTrigger.action === 'summarize') {
      setSummaryScope(contextTrigger.scope);
      void runSummarize(contextTrigger.scope, contextTrigger.selectionText);
    } else if (contextTrigger.action === 'qa') {
      setQaScope(contextTrigger.scope);
      if (contextTrigger.selectionText?.trim()) {
        setQaInput('Explique les points essentiels de ce passage.');
      }
    }
  }, [contextTrigger]);

  const isBusy = isTranslating || isSummarizing || isAnswering;
  const hasSelection = page.selection.trim().length > 0;

  const suggestedQuestions = [
    'Quels sont les 3 arguments principaux de cette page ?',
    'Quelles limites ou défis sont mentionnés ?',
    'Résume la conclusion en deux phrases.',
  ];

  return (
    <aside className="flex h-full min-h-[640px] flex-col rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111827]">
      {/* Side Panel Header */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
            <span className="font-editorial text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Lectora
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
            {page.domain} · <span className="font-mono tabular-nums">{page.wordCount}</span> mots
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={settings.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            aria-label={settings.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenOptionsTab}
            title="Ouvrir les options IA dans un onglet persistant"
            className="flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 whitespace-nowrap shrink-0 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Options</span>
            <ArrowUpRight className="h-3 w-3 opacity-60" />
          </button>
        </div>
      </div>

      {/* Active Selection Notice */}
      {hasSelection && (
        <div className="flex items-start justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-[#1A2232]">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
              Sélection active ({page.selection.trim().split(/\s+/).length} mots)
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-300">
              « {page.selection.trim()} »
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            title="Revenir à la page complète"
            className="mt-0.5 rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-3 gap-1 border-b border-zinc-200 bg-zinc-50/70 p-1.5 dark:border-zinc-800 dark:bg-[#0B0F17]/50">
        <button
          type="button"
          onClick={() => setActiveTab('translate')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'translate'
              ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-200/80 dark:bg-[#1A2232] dark:text-zinc-50 dark:ring-zinc-700'
              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          <Languages className="h-3.5 w-3.5" />
          <span>Traduire</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('summarize')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'summarize'
              ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-200/80 dark:bg-[#1A2232] dark:text-zinc-50 dark:ring-zinc-700'
              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Résumer</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('qa')}
          className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'qa'
              ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-200/80 dark:bg-[#1A2232] dark:text-zinc-50 dark:ring-zinc-700'
              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Questions</span>
        </button>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">Échec de la requête IA</p>
            <p className="mt-0.5 leading-relaxed opacity-90">{errorMessage}</p>
            <button
              type="button"
              onClick={onOpenOptionsTab}
              className="mt-1.5 font-medium underline underline-offset-2 hover:opacity-80"
            >
              Vérifier le fournisseur dans l’onglet Options
            </button>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-red-500 hover:text-red-700 dark:text-red-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Tab Content */}
      <div className="lectora-scroll flex-1 overflow-y-auto px-4 py-4">
        {activeTab === 'translate' && (
          <div className="flex h-full flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Langue cible
                </label>
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100"
                >
                  {TARGET_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Registre
                </label>
                <select
                  value={translationTone}
                  onChange={(e) => setTranslationTone(e.target.value as TranslationTone)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100"
                >
                  <option value="natural">Naturel et fluide</option>
                  <option value="faithful">Fidèle au texte</option>
                  <option value="simplified">Simplifié et clair</option>
                </select>
              </div>
            </div>

            {/* Translation Target Mode: Side Panel vs Replace directly in Page HTML */}
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Affichage de la traduction
              </label>
              <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-[#1A2232]">
                <button
                  type="button"
                  onClick={() => setTranslationMode('sidepanel')}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    translationMode === 'sidepanel'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Dans le panneau
                </button>
                <button
                  type="button"
                  onClick={() => setTranslationMode('inline-dom')}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    translationMode === 'inline-dom'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Remplacer dans la page (HTML)
                </button>
              </div>
            </div>

            {hasSelection && (
              <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-[#1A2232]">
                <button
                  type="button"
                  onClick={() => setTranslateScope('selection')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    translateScope === 'selection'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Sélection
                </button>
                <button
                  type="button"
                  onClick={() => setTranslateScope('page')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    translateScope === 'page'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Page complète
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {isTranslating ? (
                <button
                  type="button"
                  onClick={abortCurrent}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Arrêter la traduction</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runTranslate()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  <Languages className="h-3.5 w-3.5" />
                  <span>
                    {translationMode === 'inline-dom'
                      ? translateScope === 'selection' && hasSelection
                        ? 'Remplacer la sélection en HTML'
                        : 'Traduire la page en place'
                      : translateScope === 'selection' && hasSelection
                      ? 'Traduire la sélection'
                      : 'Traduire la page'}
                  </span>
                </button>
              )}

              {translationMode === 'sidepanel' && translationOutput && (
                <button
                  type="button"
                  onClick={() => void handleCopy(translationOutput, 'translate')}
                  title="Copier la traduction"
                  className="flex h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {copiedId === 'translate' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copier</span>
                    </>
                  )}
                </button>
              )}

              {isDomTranslated && !isTranslating && (
                <button
                  type="button"
                  onClick={() => {
                    setDomProgress(null);
                    onRestoreDomOriginal();
                  }}
                  title="Restaurer le texte original de la page"
                  className="flex h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Original</span>
                </button>
              )}
            </div>

            {translationMode === 'inline-dom' ? (
              <div className="flex flex-1 flex-col justify-center rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-[#0B0F17]/60">
                {isTranslating && domProgress ? (
                  <div className="space-y-2 text-center">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Remplacement du HTML en direct…
                    </p>
                    <p className="font-mono text-xs tabular-nums text-blue-700 dark:text-blue-400">
                      {domProgress.done} / {domProgress.total} blocs traduits vers {targetLanguage}
                    </p>
                    <div className="mx-auto h-1.5 w-48 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div
                        className="h-full bg-blue-700 transition-all duration-150 dark:bg-blue-500"
                        style={{
                          width: `${Math.round((domProgress.done / Math.max(1, domProgress.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : isDomTranslated ? (
                  <div className="space-y-2.5 text-center">
                    <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                      Texte de la page remplacé en {targetLanguage}
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Les nœuds HTML de la page ont été traduits directement sur place. Vous
                      pouvez restaurer le document source à tout moment.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDomProgress(null);
                        onRestoreDomOriginal();
                      }}
                      className="mx-auto inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restaurer le texte original</span>
                    </button>
                  </div>
                ) : (
                  <div className="text-center">
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Traduction directe dans le HTML ({targetLanguage})
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Remplace les titres et paragraphes directement dans la page web en conservant
                      la mise en page d’origine.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-[#0B0F17]/60">
                {translationOutput ? (
                  <SimpleMarkdown content={translationOutput} />
                ) : isTranslating ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Connexion à {activeDetails.model} en cours…
                  </p>
                ) : (
                  <div className="flex h-full min-h-[160px] flex-col justify-center text-center">
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      Prêt à traduire en {targetLanguage}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      Langue par défaut modifiable dans les Options. Surlignez un passage ou lancez
                      la traduction complète.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'summarize' && (
          <div className="flex h-full flex-col gap-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Format
                </label>
                <select
                  value={summaryFormat}
                  onChange={(e) => setSummaryFormat(e.target.value as SummaryFormat)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100"
                >
                  <option value="bullets">Points clés</option>
                  <option value="executive">Résumé exécutif</option>
                  <option value="outline">Plan structuré</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Longueur
                </label>
                <select
                  value={summaryLength}
                  onChange={(e) => setSummaryLength(e.target.value as SummaryLength)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100"
                >
                  <option value="concise">Concis</option>
                  <option value="balanced">Équilibré</option>
                  <option value="detailed">Détaillé</option>
                </select>
              </div>
            </div>

            {hasSelection && (
              <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-[#1A2232]">
                <button
                  type="button"
                  onClick={() => setSummaryScope('selection')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    summaryScope === 'selection'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Sélection
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryScope('page')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    summaryScope === 'page'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Page complète
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              {isSummarizing ? (
                <button
                  type="button"
                  onClick={abortCurrent}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Arrêter la synthèse</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void runSummarize()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>
                    {summaryScope === 'selection' && hasSelection
                      ? 'Résumer la sélection'
                      : 'Résumer la page'}
                  </span>
                </button>
              )}

              {summaryOutput && (
                <button
                  type="button"
                  onClick={() => void handleCopy(summaryOutput, 'summarize')}
                  title="Copier le résumé"
                  className="flex h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {copiedId === 'summarize' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copier</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-zinc-800 dark:bg-[#0B0F17]/60">
              {summaryOutput ? (
                <SimpleMarkdown content={summaryOutput} />
              ) : isSummarizing ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Analyse et synthèse avec {activeDetails.model}…
                </p>
              ) : (
                <div className="flex h-full min-h-[180px] flex-col justify-center text-center">
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Synthèse structurée en {targetLanguage}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    Choisissez un format et générez l’essentiel de « {page.title} ».
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'qa' && (
          <div className="flex h-full flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Contexte :{' '}
                <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                  {qaScope === 'selection' && hasSelection ? 'Sélection' : 'Page complète'}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                {hasSelection && (
                  <button
                    type="button"
                    onClick={() =>
                      setQaScope((prev) => (prev === 'selection' ? 'page' : 'selection'))
                    }
                    className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Basculer sur {qaScope === 'selection' ? 'la page' : 'la sélection'}
                  </button>
                )}
                {qaMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQaMessages([])}
                    title="Effacer la conversation"
                    className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                  >
                    <Eraser className="h-3 w-3" />
                    <span>Effacer</span>
                  </button>
                )}
              </div>
            </div>

            {qaMessages.length === 0 ? (
              <div className="flex flex-1 flex-col justify-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-[#0B0F17]/60">
                <div>
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Interroger cette page
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    Posez n’importe quelle question sur le document actif ou essayez une piste
                    ci-dessous.
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  {suggestedQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void runAskQuestion(q)}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-200 dark:hover:border-zinc-600"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-3">
                {qaMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg px-3.5 py-2.5 text-sm ${
                      msg.role === 'user'
                        ? 'ml-6 border border-blue-200 bg-blue-50/70 text-zinc-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-zinc-100'
                        : 'mr-2 border border-zinc-200 bg-zinc-50/70 text-zinc-800 dark:border-zinc-800 dark:bg-[#0B0F17]/70 dark:text-zinc-200'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="font-medium">
                        {msg.role === 'user' ? 'Vous' : activeDetails.model}
                      </span>
                      {msg.scopeLabel && <span>{msg.scopeLabel}</span>}
                    </div>
                    {msg.role === 'user' ? (
                      <p className="text-[13px] leading-relaxed">{msg.content}</p>
                    ) : msg.content ? (
                      <SimpleMarkdown content={msg.content} />
                    ) : (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Rédaction…</p>
                    )}
                  </div>
                ))}
                <div ref={qaEndRef} />
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAskQuestion();
              }}
              className="mt-auto flex items-end gap-2 pt-1"
            >
              <textarea
                rows={2}
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void runAskQuestion();
                  }
                }}
                placeholder="Poser une question sur la page…"
                className="flex-1 resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              {isAnswering ? (
                <button
                  type="button"
                  onClick={abortCurrent}
                  title="Arrêter"
                  className="flex h-[54px] w-10 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white transition-colors hover:bg-red-700"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!qaInput.trim() || isBusy}
                  title="Envoyer"
                  className="flex h-[54px] w-10 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </form>
          </div>
        )}
      </div>

      {/* Footer Quick Provider Switch */}
      <div className="flex items-center justify-between gap-2 border-t border-zinc-200 px-4 py-2.5 text-xs dark:border-zinc-800">
        <div className="flex items-center gap-1 rounded-md bg-zinc-100 p-0.5 dark:bg-[#1A2232]">
          <button
            type="button"
            onClick={() => onSwitchProviderQuick('ollama')}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              settings.activeProvider === 'ollama'
                ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Ollama
          </button>
          <button
            type="button"
            onClick={() => onSwitchProviderQuick('openai-compatible')}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              settings.activeProvider === 'openai-compatible'
                ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            API OpenAI
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenOptionsTab}
          className="max-w-[165px] truncate font-mono text-[11px] text-zinc-600 hover:text-blue-700 hover:underline dark:text-zinc-400 dark:hover:text-blue-400"
          title={`Modèle actif : ${activeDetails.model} — Cliquer pour configurer`}
        >
          {activeDetails.model}
        </button>
      </div>
    </aside>
  );
}
