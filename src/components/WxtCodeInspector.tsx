import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2, Terminal } from 'lucide-react';
import { WXT_PROJECT_FILES, downloadWxtProjectZip } from '../wxt/wxtProjectTemplate';

export function WxtCodeInspector() {
  const [selectedPath, setSelectedPath] = useState<string>('wxt.config.ts');
  const [targetBrowser, setTargetBrowser] = useState<'chrome' | 'firefox'>('chrome');
  const [copied, setCopied] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const activeFile =
    WXT_PROJECT_FILES.find((f) => f.path === selectedPath) ?? WXT_PROJECT_FILES[0];

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      await downloadWxtProjectZip();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 py-4">
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end dark:border-zinc-800">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Architecture WXT · Chrome (MV3 Side Panel) & Firefox (Sidebar Action)
          </p>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Code source WXT exportable
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Parcourez les points d’entrée générés pour WXT et téléchargez l’archive prête à
            compiler pour Chrome et Mozilla Firefox.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportZip()}
          disabled={isExporting}
          className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Download className="h-4 w-4" />
          <span>{isExporting ? 'Préparation…' : 'Télécharger le projet WXT (.zip)'}</span>
        </button>
      </div>

      {/* Browser Build Instructions Switcher */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            <Terminal className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>Commandes de compilation par navigateur</span>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-[#1A2232]">
            <button
              type="button"
              onClick={() => setTargetBrowser('chrome')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                targetBrowser === 'chrome'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Google Chrome (MV3)
            </button>
            <button
              type="button"
              onClick={() => setTargetBrowser('firefox')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                targetBrowser === 'firefox'
                  ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#111827] dark:text-zinc-50'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Mozilla Firefox
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <pre className="overflow-x-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-[#0B0F17] dark:text-zinc-200">
            {targetBrowser === 'chrome'
              ? `npm install\nnpm run dev       # Aperçu Chrome temps réel\nnpm run build     # Génère .output/chrome-mv3\nnpm run zip       # Archive .zip Chrome Web Store`
              : `npm install\nnpm run dev:firefox   # Aperçu Firefox temps réel\nnpm run build:firefox # Génère .output/firefox-mv2\nnpm run zip:firefox   # Archive .zip Firefox Add-ons`}
          </pre>

          <div className="flex flex-col justify-center text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {targetBrowser === 'chrome' ? (
              <>
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  Installation locale dans Chrome :
                </p>
                <p className="mt-1">
                  Ouvrez <code className="font-mono">chrome://extensions</code>, activez le mode
                  développeur, puis cliquez sur « Charger l’extension non empaquetée » en
                  sélectionnant <code className="font-mono">.output/chrome-mv3</code>.
                </p>
              </>
            ) : (
              <>
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  Installation locale dans Firefox :
                </p>
                <p className="mt-1">
                  Ouvrez <code className="font-mono">about:debugging#/runtime/this-firefox</code>,
                  cliquez sur « Charger un module complémentaire temporaire » et sélectionnez{' '}
                  <code className="font-mono">.output/firefox-mv2/manifest.json</code>.
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Interactive File Explorer + Code Viewer */}
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-zinc-200 bg-white lg:grid-cols-[270px_1fr] dark:border-zinc-800 dark:bg-[#111827]">
        <aside className="border-b border-zinc-200 bg-zinc-50/70 p-3 lg:border-r lg:border-b-0 dark:border-zinc-800 dark:bg-[#0B0F17]/60">
          <p className="px-2.5 pb-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Fichiers du projet WXT ({WXT_PROJECT_FILES.length})
          </p>
          <div className="flex flex-col gap-0.5">
            {WXT_PROJECT_FILES.map((file) => {
              const selected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-left font-mono text-xs transition-colors ${
                    selected
                      ? 'bg-white font-medium text-blue-700 shadow-xs ring-1 ring-zinc-200 dark:bg-[#1A2232] dark:text-blue-400 dark:ring-zinc-700'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{file.path}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                {activeFile.path}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {activeFile.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyFile()}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {copied ? (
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
          </div>

          <pre className="lectora-scroll max-h-[540px] flex-1 overflow-auto bg-zinc-50/40 p-4 font-mono text-xs leading-relaxed text-zinc-800 dark:bg-[#0B0F17] dark:text-zinc-200">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
