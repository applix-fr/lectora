import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Eye,
  EyeOff,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { fetchAvailableModels } from '../services/aiClient';
import { TARGET_LANGUAGES } from '../services/prompts';
import { DEFAULT_SETTINGS, PROVIDER_PRESETS } from '../services/storage';
import type { AIProviderType, LectoraSettings } from '../types/lectora';

interface OptionsPageViewProps {
  settings: LectoraSettings;
  onUpdateSettings: (next: LectoraSettings) => void;
  onReturnToSimulator?: () => void;
}

export function OptionsPageView({
  settings,
  onUpdateSettings,
  onReturnToSimulator,
}: OptionsPageViewProps) {
  const [draft, setDraft] = useState<LectoraSettings>(settings);
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [testingStatus, setTestingStatus] = useState<{
    type: 'idle' | 'loading' | 'success' | 'error';
    message: string;
  }>({ type: 'idle', message: '' });
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const commitSettings = (next: LectoraSettings) => {
    setDraft(next);
    onUpdateSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleSelectProvider = (provider: AIProviderType) => {
    const next = { ...draft, activeProvider: provider };
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    commitSettings(next);
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const next: LectoraSettings = {
      ...draft,
      activeProvider: 'openai-compatible',
      openAiPresetId: preset.id,
      openAiBaseUrl: preset.baseUrl,
      openAiModel: preset.defaultModel || draft.openAiModel,
    };
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    commitSettings(next);
  };

  const handlePasteApiKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        const next = { ...draft, openAiApiKey: text.trim() };
        commitSettings(next);
      }
    } catch {
      setTestingStatus({
        type: 'error',
        message: 'Accès presse-papiers refusé par le navigateur. Utilisez Ctrl+V / Cmd+V dans le champ.',
      });
    }
  };

  const handleTestConnection = async () => {
    setTestingStatus({ type: 'loading', message: 'Connexion au fournisseur en cours…' });
    try {
      const isOllama = draft.activeProvider === 'ollama';
      const models = await fetchAvailableModels({
        provider: draft.activeProvider,
        baseUrl: isOllama ? draft.ollamaBaseUrl : draft.openAiBaseUrl,
        apiKey: isOllama ? undefined : draft.openAiApiKey,
        useServerProxy: draft.useServerProxyInSimulator,
      });

      setDiscoveredModels(models);
      if (models.length > 0) {
        const currentModel = isOllama ? draft.ollamaModel : draft.openAiModel;
        if (!models.includes(currentModel)) {
          const updated = isOllama
            ? { ...draft, ollamaModel: models[0] }
            : { ...draft, openAiModel: models[0] };
          commitSettings(updated);
        }
      }

      setTestingStatus({
        type: 'success',
        message:
          models.length > 0
            ? `Connexion établie : ${models.length} modèle(s) détecté(s).`
            : 'Connexion établie, mais aucun modèle n’a été retourné par l’endpoint.',
      });
    } catch (err) {
      setTestingStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Échec de connexion au fournisseur.',
      });
    }
  };

  const handleReset = () => {
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    commitSettings({ ...DEFAULT_SETTINGS, theme: draft.theme });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4">
      {/* Persistent Options Tab Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end dark:border-zinc-800">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            Page d’options dédiée · Onglet persistant (open_in_tab: true)
          </p>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Fournisseurs IA et préférences
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Dans Chrome et Firefox, cette vue s’ouvre dans un onglet navigateur complet et ne se
            ferme jamais lorsque vous changez de fenêtre pour copier votre clé API.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {savedNotice && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Enregistré localement
            </span>
          )}
          {onReturnToSimulator && (
            <button
              type="button"
              onClick={onReturnToSimulator}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#111827] dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              Retour au simulateur
            </button>
          )}
        </div>
      </div>

      {/* Provider Mode Selector */}
      <section className="space-y-4">
        <div>
          <h2 className="font-editorial text-xl font-semibold text-zinc-950 dark:text-zinc-50">
            01. Moteur d’intelligence artificielle actif
          </h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Basculez entre une exécution 100 % locale via Ollama ou une API compatible OpenAI.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => handleSelectProvider('ollama')}
            className={`rounded-xl border p-5 text-left transition-colors ${
              draft.activeProvider === 'ollama'
                ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/25'
                : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#111827] dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Ollama (Open source local)
              </span>
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {draft.activeProvider === 'ollama' ? 'Actif' : 'Sélectionner'}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Modèles Llama 3.2, Qwen 2.5, Mistral ou Gemma exécutés directement sur votre machine
              sans aucune clé API.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleSelectProvider('openai-compatible')}
            className={`rounded-xl border p-5 text-left transition-colors ${
              draft.activeProvider === 'openai-compatible'
                ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/25'
                : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#111827] dark:hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                API compatible OpenAI
              </span>
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {draft.activeProvider === 'openai-compatible' ? 'Actif' : 'Sélectionner'}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              OpenAI, Groq, Mistral AI, OpenRouter, LM Studio, vLLM ou toute passerelle respectant
              le format <code className="font-mono">/v1/chat/completions</code>.
            </p>
          </button>
        </div>
      </section>

      {/* Active Provider Configuration */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111827]">
        {draft.activeProvider === 'ollama' ? (
          <div className="space-y-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  Configuration Ollama locale
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Assurez-vous qu’Ollama accepte les requêtes d’extension via la variable{' '}
                  <code className="font-mono">OLLAMA_ORIGINS</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={testingStatus.type === 'loading'}
                className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${testingStatus.type === 'loading' ? 'animate-spin' : ''}`}
                />
                <span>Tester et charger les modèles</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  URL du serveur Ollama
                </label>
                <input
                  type="url"
                  value={draft.ollamaBaseUrl}
                  onChange={(e) => setDraft({ ...draft, ollamaBaseUrl: e.target.value })}
                  placeholder="http://localhost:11434"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Modèle Ollama
                </label>
                <div className="flex gap-2">
                  {discoveredModels.length > 0 ? (
                    <select
                      value={draft.ollamaModel}
                      onChange={(e) => commitSettings({ ...draft, ollamaModel: e.target.value })}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                    >
                      {discoveredModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={draft.ollamaModel}
                      onChange={(e) => setDraft({ ...draft, ollamaModel: e.target.value })}
                      placeholder="llama3.2"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-[#0B0F17] dark:text-zinc-400">
              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                Autoriser Chrome & Firefox sur Ollama local :
              </p>
              <code className="mt-1.5 block overflow-x-auto font-mono text-[11px] text-zinc-800 dark:text-zinc-300">
                OLLAMA_ORIGINS="chrome-extension://*,moz-extension://*,*" ollama serve
              </code>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  Configuration API compatible OpenAI
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Sélectionnez un préréglage ou saisissez votre propre endpoint et clé d’accès.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={testingStatus.type === 'loading'}
                className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${testingStatus.type === 'loading' ? 'animate-spin' : ''}`}
                />
                <span>Tester et charger les modèles</span>
              </button>
            </div>

            {/* Preset Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    draft.openAiPresetId === preset.id
                      ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#1A2232] dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  URL de base (Base URL)
                </label>
                <input
                  type="url"
                  value={draft.openAiBaseUrl}
                  onChange={(e) => setDraft({ ...draft, openAiBaseUrl: e.target.value })}
                  placeholder="https://api.openai.com/v1"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Identifiant du modèle
                </label>
                {discoveredModels.length > 0 ? (
                  <select
                    value={draft.openAiModel}
                    onChange={(e) => commitSettings({ ...draft, openAiModel: e.target.value })}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                  >
                    {discoveredModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={draft.openAiModel}
                    onChange={(e) => setDraft({ ...draft, openAiModel: e.target.value })}
                    placeholder="gpt-4o-mini"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                  />
                )}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Clé API (stockée uniquement dans votre navigateur)
                </label>
                <span className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Stockage local uniquement
                </span>
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={draft.openAiApiKey}
                    onChange={(e) => setDraft({ ...draft, openAiApiKey: e.target.value })}
                    placeholder="sk-..."
                    autoComplete="off"
                    className="w-full rounded-lg border border-zinc-200 bg-white py-2 pr-10 pl-3 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    title={showApiKey ? 'Masquer la clé' : 'Afficher la clé'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handlePasteApiKey()}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Coller</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Connection Test Result Banner */}
        {testingStatus.type !== 'idle' && testingStatus.type !== 'loading' && (
          <div
            className={`mt-5 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
              testingStatus.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200'
            }`}
          >
            {testingStatus.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            )}
            <p className="leading-relaxed">{testingStatus.message}</p>
          </div>
        )}
      </section>

      {/* Generation & Behavior Settings */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111827]">
        <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
          02. Comportement éditorial et transport
        </h3>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Langue de traduction par défaut
            </label>
            <select
              value={draft.defaultTargetLanguage}
              onChange={(e) => commitSettings({ ...draft, defaultTargetLanguage: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Mode de traduction par défaut
            </label>
            <select
              value={draft.defaultTranslationMode}
              onChange={(e) =>
                commitSettings({
                  ...draft,
                  defaultTranslationMode: e.target.value as 'sidepanel' | 'inline-dom',
                })
              }
              className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
            >
              <option value="sidepanel">Afficher dans le panneau latéral</option>
              <option value="inline-dom">Remplacer directement dans la page (HTML)</option>
            </select>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <span>Température de génération</span>
            <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {draft.temperature.toFixed(1)}
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={draft.temperature}
            onChange={(e) =>
              setDraft({ ...draft, temperature: Number.parseFloat(e.target.value) })
            }
            className="w-full accent-blue-700 dark:accent-blue-500"
          />
        </div>

        <div className="mt-5">
          <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Instructions système personnalisées (optionnel)
          </label>
          <textarea
            rows={2}
            value={draft.customSystemPrompt}
            onChange={(e) => setDraft({ ...draft, customSystemPrompt: e.target.value })}
            placeholder="Ex. : Toujours conserver les termes techniques anglais entre parenthèses."
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-[#0B0F17]">
          <div className="flex items-start gap-2.5">
            <Server className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <div>
              <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Relais anti-CORS dans le simulateur web
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Relaie les API distantes via le serveur d’aperçu. Les adresses localhost restent
                en requête directe ; l’extension WXT compilée n’utilise aucun relais.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={draft.useServerProxyInSimulator}
            onChange={(e) =>
              commitSettings({ ...draft, useServerProxyInSimulator: e.target.checked })
            }
            className="h-4 w-4 shrink-0 accent-blue-700 dark:accent-blue-500"
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Réinitialiser par défaut</span>
          </button>

          <button
            type="button"
            onClick={() => commitSettings(draft)}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Enregistrer la configuration</span>
          </button>
        </div>
      </section>
    </div>
  );
}
