import React, { useEffect, useRef, useState } from 'react';
import {
  Edit3,
  Globe,
  Languages,
  ListChecks,
  Loader2,
  MessageSquare,
  MousePointerClick,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { SAMPLE_PAGES } from '../data/samplePages';
import type { ContextMenuTrigger, PageContext } from '../types/lectora';

interface BrowserSimulatorProps {
  page: PageContext;
  isDomTranslated: boolean;
  translatedLanguage?: string;
  onRestoreDomOriginal: () => void;
  onSelectSamplePage: (page: PageContext) => void;
  onUpdatePage: (page: PageContext) => void;
  onUpdateSelection: (selection: string) => void;
  onTriggerContextAction: (trigger: ContextMenuTrigger) => void;
  onOpenOptionsTab: () => void;
}

interface ContextMenuPosition {
  x: number;
  y: number;
  selection: string;
}

export function BrowserSimulator({
  page,
  isDomTranslated,
  translatedLanguage,
  onRestoreDomOriginal,
  onSelectSamplePage,
  onUpdatePage,
  onUpdateSelection,
  onTriggerContextAction,
  onOpenOptionsTab,
}: BrowserSimulatorProps) {
  const [urlInput, setUrlInput] = useState<string>(page.url);
  const [isLoadingUrl, setIsLoadingUrl] = useState<boolean>(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isCustomEditorOpen, setIsCustomEditorOpen] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customBody, setCustomBody] = useState<string>('');
  const [contextMenu, setContextMenu] = useState<ContextMenuPosition | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const articleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUrlInput(page.url);
    setUrlError(null);
  }, [page.id, page.url]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, []);

  const captureSelection = (): string => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return '';
    if (articleRef.current && !articleRef.current.contains(sel.anchorNode)) {
      return '';
    }
    return sel.toString().trim();
  };

  const handleMouseUp = () => {
    const selected = captureSelection();
    if (selected) {
      onUpdateSelection(selected);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const selected = captureSelection() || page.selection;
    if (selected) {
      onUpdateSelection(selected);
    }

    const menuWidth = 260;
    const menuHeight = 230;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 16);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 16);

    setContextMenu({ x: Math.max(12, x), y: Math.max(12, y), selection: selected });
  };

  const handleOpenDemoContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 260;
    const x = Math.min(rect.left, window.innerWidth - menuWidth - 16);
    const y = Math.min(rect.bottom + 6, window.innerHeight - 240);
    setContextMenu({
      x: Math.max(12, x),
      y: Math.max(12, y),
      selection: page.selection,
    });
  };

  const handleFetchUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = urlInput.trim();
    if (!target) return;

    setIsLoadingUrl(true);
    setUrlError(null);
    try {
      const response = await fetch('/api/fetch-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = (await response.json()) as {
        title?: string;
        content?: string;
        url?: string;
        error?: string;
      };
      if (!response.ok || !data.content) {
        throw new Error(data.error || 'Impossible d’extraire cette page.');
      }

      const parsed = new URL(data.url || target);
      const words = data.content.trim().split(/\s+/).filter(Boolean).length;
      onUpdatePage({
        id: `custom-${Date.now()}`,
        title: data.title || parsed.hostname,
        url: data.url || target,
        domain: parsed.hostname,
        publishedAt: 'Page chargée en direct',
        content: data.content,
        selection: '',
        wordCount: words,
      });
      setIsCustomEditorOpen(false);
    } catch (err) {
      setUrlError(
        err instanceof Error
          ? err.message
          : 'Chargement bloqué ou impossible. Collez le texte manuellement.'
      );
    } finally {
      setIsLoadingUrl(false);
    }
  };

  const handleApplyCustomText = (e: React.FormEvent) => {
    e.preventDefault();
    const body = customBody.trim();
    if (!body) return;
    const words = body.split(/\s+/).filter(Boolean).length;
    onUpdatePage({
      id: `pasted-${Date.now()}`,
      title: customTitle.trim() || 'Document collé manuellement',
      url: 'https://document.local/extrait',
      domain: 'document.local',
      publishedAt: 'Texte personnalisé',
      content: body,
      selection: '',
      wordCount: words,
    });
    setIsCustomEditorOpen(false);
  };

  const triggerAction = (
    action: 'translate' | 'summarize' | 'qa',
    scope: 'selection' | 'page',
    selectionText?: string
  ) => {
    setContextMenu(null);
    onTriggerContextAction({
      action,
      scope,
      selectionText,
      timestamp: Date.now(),
    });
  };

  const paragraphs = page.content.split(/\n\n+/).filter((p) => p.trim().length > 0);

  return (
    <div
      ref={containerRef}
      className="flex h-full min-h-[640px] flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111827]"
    >
      {/* Sample Page Tabs & Custom Text Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-[#0B0F17]/60">
        <div className="flex flex-wrap items-center gap-1">
          {SAMPLE_PAGES.map((sample, index) => {
            const active = page.id === sample.id && !isCustomEditorOpen;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setIsCustomEditorOpen(false);
                  onSelectSamplePage(sample);
                }}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-200 dark:bg-[#1A2232] dark:text-zinc-50 dark:ring-zinc-700'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Article {index + 1}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              if (!isCustomEditorOpen) {
                setCustomTitle(page.title);
                setCustomBody(page.content);
              }
              setIsCustomEditorOpen((prev) => !prev);
            }}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              isCustomEditorOpen
                ? 'bg-white text-zinc-950 shadow-xs ring-1 ring-zinc-200 dark:bg-[#1A2232] dark:text-zinc-50 dark:ring-zinc-700'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Coller un texte</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleOpenDemoContextMenu}
          className="flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <MousePointerClick className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
          <span>Menu contextuel</span>
        </button>
      </div>

      {/* Browser Address Bar */}
      <form
        onSubmit={(e) => void handleFetchUrl(e)}
        className="flex items-center gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800"
      >
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 focus-within:border-blue-600 focus-within:bg-white dark:border-zinc-700 dark:bg-[#0B0F17] dark:focus-within:bg-[#111827]">
          <Globe className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://exemple.org/article"
            className="w-full bg-transparent font-mono text-xs text-zinc-800 focus:outline-none dark:text-zinc-200"
          />
        </div>
        <button
          type="submit"
          disabled={isLoadingUrl}
          className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          {isLoadingUrl && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Charger l’URL</span>
        </button>
      </form>

      {urlError && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          {urlError}
        </div>
      )}

      {isDomTranslated && !isCustomEditorOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/70 px-4 py-2 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <span className="font-medium text-emerald-900 dark:text-emerald-200">
            HTML de la page traduit sur place ({translatedLanguage || 'Français'})
          </span>
          <button
            type="button"
            onClick={onRestoreDomOriginal}
            className="flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-50 dark:border-emerald-800 dark:bg-[#111827] dark:text-emerald-200 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Restaurer le texte original</span>
          </button>
        </div>
      )}

      {/* Quick Selection Action Strip */}
      {page.selection.trim().length > 0 && !isCustomEditorOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-blue-50/50 px-4 py-2 text-xs dark:border-zinc-800 dark:bg-blue-950/20">
          <span className="font-medium text-blue-900 dark:text-blue-200">
            Passage surligné détecté — actions rapides :
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerAction('translate', 'selection', page.selection)}
              className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-[#1A2232] dark:text-zinc-100 dark:ring-zinc-700"
            >
              Traduire
            </button>
            <button
              type="button"
              onClick={() => triggerAction('summarize', 'selection', page.selection)}
              className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-[#1A2232] dark:text-zinc-100 dark:ring-zinc-700"
            >
              Résumer
            </button>
            <button
              type="button"
              onClick={() => triggerAction('qa', 'selection', page.selection)}
              className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-[#1A2232] dark:text-zinc-100 dark:ring-zinc-700"
            >
              Questionner
            </button>
          </div>
        </div>
      )}

      {/* Simulated Webpage Viewport or Custom Paste Editor */}
      {isCustomEditorOpen ? (
        <form
          onSubmit={handleApplyCustomText}
          className="flex flex-1 flex-col gap-4 p-6"
        >
          <div>
            <h2 className="font-editorial text-xl font-semibold text-zinc-950 dark:text-zinc-50">
              Charger un texte personnalisé dans le simulateur
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Collez un article, une documentation technique ou un rapport pour tester la traduction,
              le résumé et les questions-réponses.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Titre du document
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Titre de la page..."
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-1 flex-col">
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Contenu textuel
            </label>
            <textarea
              value={customBody}
              onChange={(e) => setCustomBody(e.target.value)}
              placeholder="Collez ici le texte de votre page web..."
              className="min-h-[260px] flex-1 resize-none rounded-lg border border-zinc-200 bg-white p-3 text-sm leading-relaxed text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCustomEditorOpen(false)}
              className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Appliquer dans le simulateur
            </button>
          </div>
        </form>
      ) : (
        <article
          ref={articleRef}
          onMouseUp={handleMouseUp}
          onContextMenu={handleContextMenu}
          className="lectora-scroll flex-1 overflow-y-auto px-6 py-8 sm:px-10"
        >
          <div className="mx-auto max-w-[65ch]">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{page.domain}</span>
              {page.author && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{page.author}</span>
                </>
              )}
              {page.publishedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{page.publishedAt}</span>
                </>
              )}
            </div>

            <h1 className="mt-3 font-editorial text-2xl font-semibold leading-tight tracking-tight text-zinc-950 sm:text-3xl dark:text-zinc-50">
              {page.title}
            </h1>

            <p className="mt-4 border-b border-zinc-200 pb-4 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              Astuce : surlignez un paragraphe ou faites un clic droit sur l’article pour déclencher
              le menu contextuel de l’extension.
            </p>

            <div className="mt-6 space-y-4">
              {paragraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-[15.5px] leading-[1.72] text-zinc-800 dark:text-zinc-300"
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        </article>
      )}

      {/* Simulated Browser Right-Click Context Menu */}
      {contextMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-64 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-700 dark:bg-[#1A2232]"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Menu contextuel · Lectora
          </div>
          <div className="my-1 h-px bg-zinc-200 dark:bg-zinc-700" />

          <button
            type="button"
            onClick={() =>
              triggerAction(
                'translate',
                contextMenu.selection ? 'selection' : 'page',
                contextMenu.selection || undefined
              )
            }
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 transition-colors hover:bg-blue-50 hover:text-blue-800 dark:text-zinc-100 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
          >
            <Languages className="h-3.5 w-3.5 shrink-0" />
            <span>
              {contextMenu.selection ? 'Traduire la sélection' : 'Traduire toute la page'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerAction(
                'summarize',
                contextMenu.selection ? 'selection' : 'page',
                contextMenu.selection || undefined
              )
            }
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 transition-colors hover:bg-blue-50 hover:text-blue-800 dark:text-zinc-100 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
          >
            <ListChecks className="h-3.5 w-3.5 shrink-0" />
            <span>
              {contextMenu.selection ? 'Résumer ce passage' : 'Résumer toute la page'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerAction(
                'qa',
                contextMenu.selection ? 'selection' : 'page',
                contextMenu.selection || undefined
              )
            }
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 transition-colors hover:bg-blue-50 hover:text-blue-800 dark:text-zinc-100 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span>
              {contextMenu.selection
                ? 'Poser une question sur ce texte'
                : 'Poser une question sur la page'}
            </span>
          </button>

          <div className="my-1 h-px bg-zinc-200 dark:bg-zinc-700" />

          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              onOpenOptionsTab();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Settings className="h-3.5 w-3.5 shrink-0" />
            <span>Ouvrir les options (onglet)</span>
          </button>
        </div>
      )}
    </div>
  );
}
