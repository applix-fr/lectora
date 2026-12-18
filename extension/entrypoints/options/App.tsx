import { useEffect, useState } from 'react';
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
    const originPattern = `${parsed.protocol}//${parsed.hostname}/*`;
    if (browser.permissions?.contains && browser.permissions.request) {
      const granted = await browser.permissions.contains({ origins: [originPattern] });
      if (!granted) {
        await browser.permissions.request({ origins: [originPattern] });
      }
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
            name: `Ollama #${settings.profiles.length + 1}`,
            provider: 'ollama',
            baseUrl: 'http://localhost:11434',
            apiKey: '',
            model: 'llama3.2',
          }
        : {
            id: crypto.randomUUID(),
            name: `API #${settings.profiles.length + 1}`,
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
      name: `${activeProfile.name} (copie)`,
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
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  p.id === activeProfile?.id
                    ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-[#0B0F17] dark:text-zinc-300'
                }`}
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
                        className={`rounded-md border px-2.5 py-1 text-xs ${
                          activeProfile.presetId === preset.id
                            ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-400'
                            : 'border-zinc-200 dark:border-zinc-700'
                        }`}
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
                      className={`text-xs ${
                        status.ok
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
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
