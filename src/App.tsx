import React, { useEffect, useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { BrowserSimulator } from './components/BrowserSimulator';
import { OptionsPageView } from './components/OptionsPageView';
import { SidePanelView } from './components/SidePanelView';
import { WxtCodeInspector } from './components/WxtCodeInspector';
import { SAMPLE_PAGES } from './data/samplePages';
import { getActiveProviderDetails } from './services/aiClient';
import { loadSettings, saveSettings, syncFieldsFromProfile } from './services/storage';
import type {
  AppWorkspaceView,
  ContextMenuTrigger,
  LectoraSettings,
  PageContext,
} from './types/lectora';
import { downloadWxtProjectZip } from './wxt/wxtProjectTemplate';

export default function App() {
  const [settings, setSettings] = useState<LectoraSettings>(() => loadSettings());
  const [activeView, setActiveView] = useState<AppWorkspaceView>('simulator');
  const [sourcePage, setSourcePage] = useState<PageContext>(SAMPLE_PAGES[0]);
  const [domTranslation, setDomTranslation] = useState<{
    title: string;
    content: string;
    language: string;
  } | null>(null);
  const [contextTrigger, setContextTrigger] = useState<ContextMenuTrigger | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const displayedPage: PageContext = domTranslation
    ? {
        ...sourcePage,
        title: domTranslation.title,
        content: domTranslation.content,
      }
    : sourcePage;

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Global keyboard shortcuts mirroring Chrome/Firefox commands (Alt+L, Alt+T, Alt+S)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 'l') {
        e.preventDefault();
        setActiveView('simulator');
      } else if (key === 't') {
        e.preventDefault();
        setActiveView('simulator');
        setContextTrigger({
          action: 'translate',
          scope: sourcePage.selection.trim() ? 'selection' : 'page',
          selectionText: sourcePage.selection.trim() || undefined,
          forceInlineDom: true,
          timestamp: Date.now(),
        });
      } else if (key === 's') {
        e.preventDefault();
        setActiveView('simulator');
        setContextTrigger({
          action: 'summarize',
          scope: sourcePage.selection.trim() ? 'selection' : 'page',
          selectionText: sourcePage.selection.trim() || undefined,
          timestamp: Date.now(),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sourcePage.selection]);

  const handleUpdateSettings = (next: LectoraSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleToggleTheme = () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    handleUpdateSettings({ ...settings, theme: nextTheme });
  };

  const handleSelectProfile = (profileId: string) => {
    const found = settings.profiles.find((p) => p.id === profileId);
    if (!found) return;
    handleUpdateSettings(syncFieldsFromProfile(settings, found));
  };

  const handleUpdateSelection = (selection: string) => {
    setSourcePage((prev) => ({ ...prev, selection }));
  };

  const handleTriggerContextAction = (trigger: ContextMenuTrigger) => {
    if (trigger.selectionText !== undefined) {
      setSourcePage((prev) => ({ ...prev, selection: trigger.selectionText ?? '' }));
    }
    setActiveView('simulator');
    setContextTrigger(trigger);
  };

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      await downloadWxtProjectZip();
    } finally {
      setIsExporting(false);
    }
  };

  const activeDetails = getActiveProviderDetails(settings);
  const activeProfile =
    settings.profiles.find((p) => p.id === settings.activeProfileId) ?? settings.profiles[0];

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#111827] transition-colors dark:bg-[#0B0F17] dark:text-[#F3F4F6]">
      {/* Top Bar: 3-Zone Contract */}
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111827]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => setActiveView('simulator')}
            className="font-editorial text-xl font-semibold tracking-tight text-zinc-950 whitespace-nowrap shrink-0 dark:text-zinc-50"
          >
            Lectora
          </button>

          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveView('simulator')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'simulator'
                  ? 'border-blue-700 text-zinc-950 dark:border-blue-400 dark:text-zinc-50'
                  : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100'
              }`}
            >
              Simulateur
            </button>

            <button
              type="button"
              onClick={() => setActiveView('options')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'options'
                  ? 'border-blue-700 text-zinc-950 dark:border-blue-400 dark:text-zinc-50'
                  : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100'
              }`}
            >
              Onglet Options
            </button>

            <button
              type="button"
              onClick={() => setActiveView('wxt')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'wxt'
                  ? 'border-blue-700 text-zinc-950 dark:border-blue-400 dark:text-zinc-50'
                  : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100'
              }`}
            >
              Code WXT
            </button>
          </nav>

          <button
            type="button"
            onClick={() => void handleExportZip()}
            disabled={isExporting}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? 'Export…' : 'Exporter WXT (.zip)'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {activeView === 'simulator' && (
          <div className="space-y-4">
            {/* Workspace Sub-toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  Extension Chrome & Firefox (WXT)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Profil :{' '}
                  <button
                    type="button"
                    onClick={() => setActiveView('options')}
                    className="font-mono text-zinc-800 underline decoration-zinc-300 underline-offset-2 hover:text-blue-700 dark:text-zinc-200 dark:decoration-zinc-700 dark:hover:text-blue-400"
                  >
                    {activeProfile?.name || activeDetails.provider} / {activeDetails.model}
                  </button>
                </span>
                <span aria-hidden="true">·</span>
                <span className="hidden md:inline">
                  Raccourcis : <kbd className="font-mono">Alt+T</kbd> Traduire ·{' '}
                  <kbd className="font-mono">Alt+S</kbd> Résumer
                </span>
              </div>

              <button
                type="button"
                onClick={handleToggleTheme}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#111827] dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {settings.theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5" />
                    <span>Mode clair</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    <span>Mode sombre</span>
                  </>
                )}
              </button>
            </div>

            {/* Balanced 2-Column Simulator + Side Panel */}
            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[1fr_410px]">
              <BrowserSimulator
                page={displayedPage}
                isDomTranslated={Boolean(domTranslation)}
                translatedLanguage={domTranslation?.language}
                onRestoreDomOriginal={() => setDomTranslation(null)}
                onSelectSamplePage={(sample) => {
                  setDomTranslation(null);
                  setSourcePage({ ...sample, selection: '' });
                }}
                onUpdatePage={(nextPage) => {
                  setDomTranslation(null);
                  setSourcePage(nextPage);
                }}
                onUpdateSelection={handleUpdateSelection}
                onTriggerContextAction={handleTriggerContextAction}
                onOpenOptionsTab={() => setActiveView('options')}
              />

              <SidePanelView
                page={sourcePage}
                settings={settings}
                contextTrigger={contextTrigger}
                isDomTranslated={Boolean(domTranslation)}
                onApplyDomTranslation={(title, content, language) =>
                  setDomTranslation({ title, content, language })
                }
                onRestoreDomOriginal={() => setDomTranslation(null)}
                onClearSelection={() => setSourcePage((prev) => ({ ...prev, selection: '' }))}
                onToggleTheme={handleToggleTheme}
                onOpenOptionsTab={() => setActiveView('options')}
                onSelectProfile={handleSelectProfile}
              />
            </div>
          </div>
        )}

        {activeView === 'options' && (
          <OptionsPageView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onReturnToSimulator={() => setActiveView('simulator')}
          />
        )}

        {activeView === 'wxt' && <WxtCodeInspector />}
      </main>
    </div>
  );
}
