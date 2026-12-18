import React, { useEffect, useState } from 'react';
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
      setStatus(`${found.length} modèle(s) détecté(s).`);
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
          className={`rounded-xl border p-4 text-left text-sm font-medium ${
            settings.activeProvider === 'ollama'
              ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
              : 'border-zinc-200 dark:border-zinc-800'
          }`}
        >
          Ollama (Local)
        </button>
        <button
          type="button"
          onClick={() => setSettings({ ...settings, activeProvider: 'openai-compatible' })}
          className={`rounded-xl border p-4 text-left text-sm font-medium ${
            settings.activeProvider === 'openai-compatible'
              ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
              : 'border-zinc-200 dark:border-zinc-800'
          }`}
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
