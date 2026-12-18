import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  CopyPlus,
  Eye,
  EyeOff,
  Keyboard,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { fetchAvailableModels } from '../services/aiClient';
import { TARGET_LANGUAGES } from '../services/prompts';
import { DEFAULT_SETTINGS, PROVIDER_PRESETS, syncFieldsFromProfile } from '../services/storage';
import type { AIProfile, AIProviderType, LectoraSettings } from '../types/lectora';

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

  const activeProfile =
    draft.profiles.find((p) => p.id === draft.activeProfileId) ?? draft.profiles[0];

  const commitSettings = (next: LectoraSettings) => {
    setDraft(next);
    onUpdateSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const updateCurrentProfile = (patch: Partial<AIProfile>, autoSave = false) => {
    const updatedProfiles = draft.profiles.map((p) =>
      p.id === activeProfile.id ? { ...p, ...patch } : p
    );
    const updatedActive = updatedProfiles.find((p) => p.id === activeProfile.id)!;
    const synced = syncFieldsFromProfile({ ...draft, profiles: updatedProfiles }, updatedActive);
    if (autoSave) {
      commitSettings(synced);
    } else {
      setDraft(synced);
    }
  };

  const handleSelectProfile = (profileId: string) => {
    const target = draft.profiles.find((p) => p.id === profileId);
    if (!target) return;
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    commitSettings(syncFieldsFromProfile(draft, target));
  };

  const handleCreateProfile = (provider: AIProviderType) => {
    const newId = `profile-${Date.now()}`;
    const newProfile: AIProfile =
      provider === 'ollama'
        ? {
            id: newId,
            name: `Ollama (${draft.profiles.length + 1})`,
            provider: 'ollama',
            baseUrl: 'http://localhost:11434',
            apiKey: '',
            model: 'llama3.2',
          }
        : {
            id: newId,
            name: `API OpenAI (${draft.profiles.length + 1})`,
            provider: 'openai-compatible',
            baseUrl: 'https://api.openai.com/v1',
            apiKey: '',
            model: 'gpt-4o-mini',
            presetId: 'openai',
          };

    const next = syncFieldsFromProfile(
      { ...draft, profiles: [...draft.profiles, newProfile] },
      newProfile
    );
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    commitSettings(next);
  };

  const handleDuplicateProfile = () => {
    const newId = `profile-${Date.now()}`;
    const copy: AIProfile = {
      ...activeProfile,
      id: newId,
      name: `${activeProfile.name} (copie)`,
    };
    const next = syncFieldsFromProfile({ ...draft, profiles: [...draft.profiles, copy] }, copy);
    commitSettings(next);
  };

  const handleDeleteProfile = (profileId: string) => {
    if (draft.profiles.length <= 1) return;
    const remaining = draft.profiles.filter((p) => p.id !== profileId);
    const nextActive =
      profileId === activeProfile.id
        ? remaining[0]
        : remaining.find((p) => p.id === activeProfile.id) ?? remaining[0];
    commitSettings(syncFieldsFromProfile({ ...draft, profiles: remaining }, nextActive));
  };

  const handleSelectProvider = (provider: AIProviderType) => {
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    if (provider === 'ollama') {
      updateCurrentProfile(
        {
          provider: 'ollama',
          baseUrl: activeProfile.provider === 'ollama' ? activeProfile.baseUrl : 'http://localhost:11434',
          model: activeProfile.provider === 'ollama' ? activeProfile.model : 'llama3.2',
        },
        true
      );
    } else {
      updateCurrentProfile(
        {
          provider: 'openai-compatible',
          baseUrl:
            activeProfile.provider === 'openai-compatible'
              ? activeProfile.baseUrl
              : 'https://api.openai.com/v1',
          model:
            activeProfile.provider === 'openai-compatible' ? activeProfile.model : 'gpt-4o-mini',
          presetId: activeProfile.presetId ?? 'openai',
        },
        true
      );
    }
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDiscoveredModels([]);
    setTestingStatus({ type: 'idle', message: '' });
    updateCurrentProfile(
      {
        provider: 'openai-compatible',
        presetId: preset.id,
        name: preset.label,
        baseUrl: preset.baseUrl,
        model: preset.defaultModel || activeProfile.model,
      },
      true
    );
  };

  const handlePasteApiKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        updateCurrentProfile({ apiKey: text.trim() }, true);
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
      const models = await fetchAvailableModels({
        provider: activeProfile.provider,
        baseUrl: activeProfile.baseUrl,
        apiKey: activeProfile.provider === 'ollama' ? undefined : activeProfile.apiKey,
        useServerProxy: draft.useServerProxyInSimulator,
      });

      setDiscoveredModels(models);
      if (models.length > 0 && !models.includes(activeProfile.model)) {
        updateCurrentProfile({ model: models[0] }, true);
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
            Profils IA, raccourcis et préférences
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Dans Chrome et Firefox, cette vue s’ouvre dans un onglet navigateur complet et ne se
            ferme jamais lorsque vous changez de fenêtre pour copier vos clés API.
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

      {/* Saved AI Profiles Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-zinc-950 dark:text-zinc-50">
              01. Profils d’intelligence artificielle enregistrés
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Créez plusieurs profils (Ollama maison, Groq, Mistral, OpenAI) et basculez-y en
              un clic depuis le panneau latéral.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCreateProfile('ollama')}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#111827] dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Profil Ollama</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreateProfile('openai-compatible')}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#111827] dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Profil API</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {draft.profiles.map((profile) => {
            const isSelected = profile.id === activeProfile.id;
            return (
              <div
                key={profile.id}
                onClick={() => handleSelectProfile(profile.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectProfile(profile.id);
                  }
                }}
                className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/25'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#111827] dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {profile.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {profile.provider === 'ollama' ? 'Ollama local' : 'OpenAI-compatible'} ·{' '}
                      <span className="font-mono">{profile.model || 'non défini'}</span>
                    </p>
                  </div>
                  {draft.profiles.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteProfile(profile.id);
                      }}
                      title="Supprimer ce profil"
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <span className="truncate font-mono text-zinc-500 dark:text-zinc-400">
                    {profile.baseUrl}
                  </span>
                  <span
                    className={`ml-2 shrink-0 font-medium ${
                      isSelected ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-400'
                    }`}
                  >
                    {isSelected ? 'Actif' : 'Activer'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Profile Editor */}
      <section className="space-y-5 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111827]">
        <div className="flex flex-col justify-between gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-center dark:border-zinc-800">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="min-w-[200px] flex-1">
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Nom du profil sélectionné
              </label>
              <input
                type="text"
                value={activeProfile.name}
                onChange={(e) => updateCurrentProfile({ name: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Type de moteur
              </label>
              <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-[#0B0F17]">
                <button
                  type="button"
                  onClick={() => handleSelectProvider('ollama')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeProfile.provider === 'ollama'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#1A2232] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Ollama local
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectProvider('openai-compatible')}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeProfile.provider === 'openai-compatible'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#1A2232] dark:text-zinc-50'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  API OpenAI
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end">
            <button
              type="button"
              onClick={handleDuplicateProfile}
              title="Dupliquer ce profil"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <CopyPlus className="h-3.5 w-3.5" />
              <span>Dupliquer</span>
            </button>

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
        </div>

        {activeProfile.provider === 'ollama' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  URL du serveur Ollama
                </label>
                <input
                  type="url"
                  value={activeProfile.baseUrl}
                  onChange={(e) => updateCurrentProfile({ baseUrl: e.target.value })}
                  placeholder="http://localhost:11434"
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Modèle Ollama
                </label>
                {discoveredModels.length > 0 ? (
                  <select
                    value={activeProfile.model}
                    onChange={(e) => updateCurrentProfile({ model: e.target.value }, true)}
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
                    value={activeProfile.model}
                    onChange={(e) => updateCurrentProfile({ model: e.target.value })}
                    placeholder="llama3.2"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-100"
                  />
                )}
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
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {PROVIDER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeProfile.presetId === preset.id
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
                  value={activeProfile.baseUrl}
                  onChange={(e) => updateCurrentProfile({ baseUrl: e.target.value })}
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
                    value={activeProfile.model}
                    onChange={(e) => updateCurrentProfile({ model: e.target.value }, true)}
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
                    value={activeProfile.model}
                    onChange={(e) => updateCurrentProfile({ model: e.target.value })}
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
                    value={activeProfile.apiKey}
                    onChange={(e) => updateCurrentProfile({ apiKey: e.target.value })}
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

        {testingStatus.type !== 'idle' && testingStatus.type !== 'loading' && (
          <div
            className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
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

      {/* Generation & Keyboard Shortcuts */}
      <section className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111827]">
        <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
          02. Langue par défaut, comportement et raccourcis clavier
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

        {/* Keyboard shortcuts overview */}
        <div className="mt-5 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-[#0B0F17]">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            <Keyboard className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>Raccourcis clavier (Simulateur + Extension Chrome & Firefox)</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-zinc-600 sm:grid-cols-3 dark:text-zinc-400">
            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-[#111827]">
              <span>Ouvrir Lectora</span>
              <kbd className="font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                Alt+L
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-[#111827]">
              <span>Traduire en place</span>
              <kbd className="font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                Alt+T
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-[#111827]">
              <span>Résumer la page</span>
              <kbd className="font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                Alt+S
              </kbd>
            </div>
          </div>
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
